import * as BackgroundFetch from 'expo-background-fetch';
import * as TaskManager from 'expo-task-manager';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { initDatabase, getDatabase, addTransactionDirect } from '../../services/database';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SETTINGS_KEYS } from '../../services/notifications/NotificationManager';

const isExpoGo =
  Constants.appOwnership === 'expo' ||
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

const TASK_NAME = 'SCHEDULED_EXPENSE_CHECK';

TaskManager.defineTask(TASK_NAME, async () => {
  try {
    await checkAndProcessScheduled();
    return BackgroundFetch.BackgroundFetchResult.NewData;
  } catch (e) {
    console.error('Scheduled expense background task failed:', e);
    return BackgroundFetch.BackgroundFetchResult.Failed;
  }
});

const BACKGROUND_NOTIF_TASK = 'BACKGROUND_SCHEDULED_NOTIFICATION_HANDLER';

TaskManager.defineTask(BACKGROUND_NOTIF_TASK, async ({ data, error, executionInfo }) => {
  if (error) {
    console.error('[Background Notification] Task error:', error);
    return;
  }
  if (!data) return;

  const isResponse = 'actionIdentifier' in data;
  if (isResponse) {
    const { actionIdentifier, notification } = data;
    const notifData = notification?.request?.content?.data || {};
    const schedId = notifData.schedId || notifData.sched_id;
    const logId = notifData.logId || null;
    const dateISO = notifData.scheduledDate || new Date().toISOString().split('T')[0];

    if (actionIdentifier === 'SCHED_APPROVE' || actionIdentifier.startsWith('SCHED_APPROVE')) {
      try {
        await approveScheduled(logId, schedId, dateISO);
      } catch (e) {
        console.error('[Background Notification] approveScheduled error:', e);
      }
    } else if (actionIdentifier === 'SCHED_REJECT' || actionIdentifier.startsWith('SCHED_REJECT')) {
      try {
        await rejectScheduled(logId, schedId, dateISO);
      } catch (e) {
        console.error('[Background Notification] rejectScheduled error:', e);
      }
    }
  }
});

export async function registerBackgroundNotificationTask() {
  if (isExpoGo) return;
  try {
    await Notifications.registerTaskAsync(BACKGROUND_NOTIF_TASK);
  } catch (e) {
    console.warn('[ScheduledExpenseEngine] Failed to register background notification task:', e);
  }
}

export async function registerScheduledExpenseTask() {
  if (isExpoGo) {
    // In Expo Go, Background Fetch is not supported; foreground intervals and on-launch checks handle scheduling.
    return;
  }
  try {
    await BackgroundFetch.registerTaskAsync(TASK_NAME, {
      minimumInterval: 15 * 60, // 15 minutes
      stopOnTerminate: false,
      startOnBoot: true,
    });
  } catch (e) {
    console.warn('Background task registration failed:', e);
  }
}

export async function unregisterScheduledExpenseTask() {
  if (isExpoGo) return;
  try {
    await BackgroundFetch.unregisterTaskAsync(TASK_NAME);
  } catch (e) {
    console.warn('Background task unregistration failed:', e);
  }
}

let _isCheckRunning = false;

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// DELIVERED NOTIFICATION CLEANUP
// Dismisses all notifications for a specific schedule
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export async function dismissAllNotificationsForSchedule(schedId) {
  if (!schedId) return;
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    const targetId = Number(schedId);
    for (const n of presented) {
      const id = n.request.identifier;
      const data = n.request.content.data || {};
      const numSchedId = Number(data.schedId || data.sched_id);
      if (
        id.startsWith(`sched_pending_${schedId}_`) ||
        id.startsWith(`sched_trigger_${schedId}_`) ||
        id.startsWith(`sched_created_${schedId}_`) ||
        numSchedId === targetId
      ) {
        await Notifications.dismissNotificationAsync(id).catch(() => {});
      }
    }
  } catch (e) {
    console.warn('[ScheduledExpenseEngine] dismissAllNotificationsForSchedule error:', e);
  }
}

// Dismisses stale approval notifications whose log action is no longer 'pending'.
// Called every foreground event to keep the notification drawer clean.
async function dismissStaleApprovalNotifications(db) {
  try {
    const delivered = await Notifications.getPresentedNotificationsAsync();
    for (const n of delivered) {
      const id = n.request.identifier;
      const data = n.request.content.data || {};
      const schedId = data.schedId || data.sched_id;

      if (
        id.startsWith('sched_pending_') || 
        id.startsWith('sched_trigger_') || 
        data.type === 'sched_approval' || 
        data.type === 'sched_trigger'
      ) {
        let log = null;
        if (id.startsWith('sched_pending_')) {
          log = await db.getFirstAsync(
            'SELECT action FROM scheduled_expense_log WHERE notification_id = ?',
            [id]
          );
        }
        if (!log && schedId) {
          log = await db.getFirstAsync(
            `SELECT action FROM scheduled_expense_log 
             WHERE scheduled_expense_id = ? 
             ORDER BY scheduled_date DESC, id DESC LIMIT 1`,
            [schedId]
          );
        }
        // If the log action is resolved (approved/rejected/missed), dismiss from drawer
        if (log && log.action !== 'pending') {
          await Notifications.dismissNotificationAsync(id).catch(() => {});
        }
      }
    }
  } catch (e) {
    console.warn('[ScheduledExpenseEngine] Stale notification cleanup failed:', e);
  }
}

export async function checkAndProcessScheduled() {
  if (_isCheckRunning) {
    console.log('[ScheduledExpenseEngine] checkAndProcessScheduled already running, skipping concurrent execution.');
    return;
  }
  _isCheckRunning = true;

  try {
    await initDatabase();
    const db = getDatabase();
    const now = new Date();
    const todayDayOfWeek = now.getDay() + 1; // 1=Sun...7=Sat
    const todayISO = now.toISOString().split('T')[0];
    const currentHour = now.getHours().toString().padStart(2, '0');
    const currentMin = now.getMinutes().toString().padStart(2, '0');
    const currentTime = `${currentHour}:${currentMin}`;

    // ── CLEANUP: Dismiss stale delivered approval notifications ──────────────
    await dismissStaleApprovalNotifications(db);

    // Fetch presented notifications once to check for active notifications
    const presented = await Notifications.getPresentedNotificationsAsync().catch(() => []);
    const presentedSchedIds = new Set();
    const presentedNotifMap = new Map();
    for (const n of presented) {
      const sId = n.request.content.data?.schedId || n.request.content.data?.sched_id;
      if (sId) {
        presentedSchedIds.add(Number(sId));
        presentedNotifMap.set(Number(sId), n.request.identifier);
      }
      const match = n.request.identifier.match(/^sched_(?:trigger|pending)_(\d+)_/);
      if (match) {
        presentedSchedIds.add(Number(match[1]));
        presentedNotifMap.set(Number(match[1]), n.request.identifier);
      }
    }

    // 1. Process today's scheduled expenses
    // IDEMPOTENCY GATE: last_notified_date guards against re-firing notifications
    // on every foreground/interval event for manual-approval schedules.
    const schedules = await db.getAllAsync(`
      SELECT se.*, c.name as category_name, a.name as account_name,
             cs.name as subcategory_name
      FROM scheduled_expenses se
      LEFT JOIN categories c ON se.category_id = c.id
      LEFT JOIN accounts a ON se.account_id = a.id
      LEFT JOIN category_subcategories cs ON se.subcategory_id = cs.id
      WHERE se.is_active = 1
      AND se.status = 'active'
      AND se.scheduled_time <= ?
      AND (se.last_created_date IS NULL OR se.last_created_date < ?)
    `, [currentTime, todayISO]);

    for (const se of schedules) {
      let daysArray;
      try {
        daysArray = JSON.parse(se.days_of_week);
      } catch {
        continue;
      }
      if (!daysArray.includes(todayDayOfWeek)) continue;

      const existingLog = await db.getFirstAsync(`
        SELECT id FROM scheduled_expense_log
        WHERE scheduled_expense_id = ? AND scheduled_date = ?
        AND action IN ('auto_created', 'approved', 'rejected', 'pending', 'missed')
      `, [se.id, todayISO]);

      if (existingLog) continue;

      // IDEMPOTENCY: If notification is ALREADY presented in drawer today:
      if (presentedSchedIds.has(se.id)) {
        await db.runAsync(
          'UPDATE scheduled_expenses SET last_notified_date = ? WHERE id = ?',
          [todayISO, se.id]
        );
        await db.runAsync(
          `INSERT OR IGNORE INTO scheduled_expense_log 
             (scheduled_expense_id, scheduled_date, scheduled_time, action, amount, notification_id)
           VALUES (?, ?, ?, 'pending', ?, ?)`,
          [se.id, todayISO, se.scheduled_time, se.amount, presentedNotifMap.get(se.id) || null]
        );
        continue; // Skip sending duplicate notification
      }

      if (se.auto_create === 1) {
        await autoCreateExpense(se, todayISO);
      } else {
        // IDEMPOTENCY: Only send approval notification if not already notified today
        if (se.last_notified_date === todayISO) continue;
        await sendApprovalNotification(se, todayISO);
      }
    }

    // 2. 7-day historical catch-up for days the user missed/app wasn't running
    for (let i = 1; i <= 7; i++) {
      const pastDate = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const pastISO = pastDate.toISOString().split('T')[0];
      const pastDayOfWeek = pastDate.getDay() + 1;

      const pastSchedules = await db.getAllAsync(`
        SELECT se.*, c.name as category_name, a.name as account_name,
               cs.name as subcategory_name
        FROM scheduled_expenses se
        LEFT JOIN categories c ON se.category_id = c.id
        LEFT JOIN accounts a ON se.account_id = a.id
        LEFT JOIN category_subcategories cs ON se.subcategory_id = cs.id
        WHERE se.is_active = 1
        AND se.status = 'active'
        AND date(se.created_at) <= ?
        AND (se.last_created_date IS NULL OR se.last_created_date < ?)
      `, [pastISO, pastISO]);

      for (const se of pastSchedules) {
        let daysArray;
        try {
          daysArray = JSON.parse(se.days_of_week);
        } catch {
          continue;
        }
        if (!daysArray.includes(pastDayOfWeek)) continue;

        const existingLog = await db.getFirstAsync(`
          SELECT id FROM scheduled_expense_log
          WHERE scheduled_expense_id = ? AND scheduled_date = ?
        `, [se.id, pastISO]);

        if (existingLog) continue;

        if (se.auto_create === 1) {
          // Auto-create schedules that are missed are logged as 'missed' to avoid retroactive transactions
          await db.runAsync(`
            INSERT OR IGNORE INTO scheduled_expense_log 
              (scheduled_expense_id, scheduled_date, scheduled_time, action, amount)
            VALUES (?, ?, ?, 'missed', ?)
          `, [se.id, pastISO, se.scheduled_time, se.amount]);
        } else {
          // Manual approval schedules remain 'pending' so user can approve them anytime.
          // Do NOT send a new notification for past dates — user can review in the app.
          await db.runAsync(`
            INSERT OR IGNORE INTO scheduled_expense_log 
              (scheduled_expense_id, scheduled_date, scheduled_time, action, amount)
            VALUES (?, ?, ?, 'pending', ?)
          `, [se.id, pastISO, se.scheduled_time, se.amount]);
        }
      }
    }
  } finally {
    _isCheckRunning = false;
  }
}

async function autoCreateExpense(se, todayISO) {
  const db = getDatabase();

  try {
    const scheduledTime = se.scheduled_time || '12:00';
    const expenseDateISO = `${todayISO}T${scheduledTime}:00.000`;
    // Create transaction using direct function (bypass limits/throttles)
    const txId = await addTransactionDirect({
      amount: se.amount,
      category: se.category_name || 'Other',
      subcategory: se.subcategory_name || '',
      account_id: se.account_id,
      date: expenseDateISO,
      description: se.description || `Auto: ${se.name}`,
      source: 'scheduled',
    });

    // Update last_created_date
    await db.runAsync(
      'UPDATE scheduled_expenses SET last_created_date = ?, updated_at = datetime(\'now\') WHERE id = ?',
      [todayISO, se.id]
    );

    // Log the action
    await db.runAsync(`
      INSERT OR IGNORE INTO scheduled_expense_log 
        (scheduled_expense_id, scheduled_date, scheduled_time, action, transaction_id, amount)
      VALUES (?, ?, ?, 'auto_created', ?, ?)
    `, [se.id, todayISO, se.scheduled_time, txId, se.amount]);

    // Check setting for auto-create notification
    const masterEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_MASTER_ENABLED);
    const autoConfirmEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_SCHED_AUTO_CONFIRM);

    if (masterEnabled !== 'false' && autoConfirmEnabled !== 'false') {
      // Send confirmation notification
      await Notifications.scheduleNotificationAsync({
        identifier: `sched_created_${se.id}_${todayISO}`,
        content: {
          title: '✅ Auto-expense created',
          body: `₹${se.amount} added for ${se.name} (${se.category_name})`,
          sound: true,
          data: { type: 'sched_auto_created', schedId: se.id },
          channelId: 'scheduled-expenses',
        },
        trigger: null,
      });
    }
  } catch (e) {
    console.error('Auto-create expense failed:', e);
  }
}

async function sendApprovalNotification(se, todayISO) {
  const db = getDatabase();

  // Check settings for approval notification
  const masterEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_MASTER_ENABLED);
  const approvalEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_SCHED_APPROVAL);

  if (masterEnabled === 'false' || approvalEnabled === 'false') {
    return; // User disabled approvals
  }

  const notifId = `sched_pending_${se.id}_${todayISO}`;

  // Insert pending log
  let result;
  try {
    result = await db.runAsync(`
      INSERT OR IGNORE INTO scheduled_expense_log 
        (scheduled_expense_id, scheduled_date, scheduled_time, action, amount, notification_id)
      VALUES (?, ?, ?, 'pending', ?, ?)
    `, [se.id, todayISO, se.scheduled_time, se.amount, notifId]);
  } catch (err) {
    console.warn('[ScheduledExpenseEngine] Duplicate log prevented:', err);
    return;
  }

  if (!result || result.changes === 0) {
    return; // Row already existed for this date, ignore duplicate
  }

  const logId = result.lastInsertRowId;

  // Parse scheduled time to set exact trigger
  const [hour, minute] = (se.scheduled_time || '09:00').split(':').map(Number);
  const now = new Date();
  const triggerDate = new Date(now);
  triggerDate.setHours(hour, minute, 0, 0);
  const triggerConfig = triggerDate > now
    ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date: triggerDate }
    : null;

  // Schedule approval notification with action buttons
  await Notifications.scheduleNotificationAsync({
    identifier: notifId,
    content: {
      title: `💸 Expense Due: ${se.name}`,
      body: `₹${se.amount} · ${se.category_name || 'Other'} · ${se.account_name || 'Account'}\nTap to approve or reject`,
      sound: true,
      data: {
        type: 'sched_approval',
        schedId: se.id,
        sched_id: se.id,
        logId,
        scheduledDate: todayISO,
      },
      categoryIdentifier: 'SCHED_APPROVAL_ACTIONS',
      channelId: 'scheduled-expenses',
    },
    trigger: triggerConfig,
  });

  // ── IDEMPOTENCY GATE: Record that we've notified today ───────────────────
  await db.runAsync(
    'UPDATE scheduled_expenses SET last_notified_date = ? WHERE id = ?',
    [todayISO, se.id]
  );
}

/**
 * Approve a scheduled expense.
 * @param {number|null} logId
 * @param {number|null} [schedId=null]
 * @param {string|null} [dateISO=null]
 */
export async function approveScheduled(logId, schedId = null, dateISO = null) {
  await initDatabase();
  const db = getDatabase();
  let resolvedLogId = logId;

  try {
    if (!resolvedLogId && schedId && dateISO) {
      const existing = await db.getFirstAsync(
        `SELECT id FROM scheduled_expense_log 
         WHERE scheduled_expense_id = ? AND scheduled_date = ? 
         AND action IN ('pending', 'auto_created', 'approved', 'rejected')`,
        [schedId, dateISO]
      );
      if (existing) {
        resolvedLogId = existing.id;
      } else {
        const se = await db.getFirstAsync(`SELECT * FROM scheduled_expenses WHERE id = ?`, [schedId]);
        const result = await db.runAsync(
          `INSERT OR IGNORE INTO scheduled_expense_log (scheduled_expense_id, scheduled_date, scheduled_time, action, amount)
           VALUES (?, ?, ?, 'pending', ?)`,
          [schedId, dateISO, se?.scheduled_time || '00:00', se?.amount || 0]
        );
        resolvedLogId = result.lastInsertRowId;
      }
    }

    if (!resolvedLogId) return;

    const log = await db.getFirstAsync(
      'SELECT * FROM scheduled_expense_log WHERE id = ?', [resolvedLogId]
    );
    if (!log || log.action !== 'pending') return;

    const se = await db.getFirstAsync(`
      SELECT se.*, c.name as category_name, cs.name as subcategory_name
      FROM scheduled_expenses se
      LEFT JOIN categories c ON se.category_id = c.id
      LEFT JOIN category_subcategories cs ON se.subcategory_id = cs.id
      WHERE se.id = ?
    `, [log.scheduled_expense_id]);
    if (!se) return;

    // Create the transaction using scheduled_date instead of current timestamp
    const scheduledTime = log.scheduled_time || se.scheduled_time || '12:00';
    const scheduledDateISO = `${log.scheduled_date}T${scheduledTime}:00.000`;

    const txId = await addTransactionDirect({
      amount: log.amount,
      category: se.category_name || 'Other',
      subcategory: se.subcategory_name || '',
      account_id: se.account_id,
      date: scheduledDateISO,
      description: se.description || `Approved: ${se.name}`,
      source: 'scheduled',
    });

    // Update log
    await db.runAsync(
      `UPDATE scheduled_expense_log SET action = 'approved', transaction_id = ? WHERE id = ?`,
      [txId, resolvedLogId]
    );

    // Update last_created_date and last_notified_date
    await db.runAsync(
      `UPDATE scheduled_expenses SET last_created_date = ?, last_notified_date = ?, updated_at = datetime('now') WHERE id = ?`,
      [log.scheduled_date, log.scheduled_date, se.id]
    );

    // ── Dismiss ALL approval notifications for this schedule from the drawer ──
    await dismissAllNotificationsForSchedule(se.id);

    if (log.notification_id) {
      // Cancel if still scheduled (future trigger)
      await Notifications.cancelScheduledNotificationAsync(log.notification_id).catch(() => {});
      // Dismiss if already delivered (in notification drawer)
      await Notifications.dismissNotificationAsync(log.notification_id).catch(() => {});
    }

    // Show brief confirmation
    await Notifications.scheduleNotificationAsync({
      identifier: `sched_approved_${resolvedLogId}`,
      content: {
        title: `✅ ${se.name} expense saved`,
        body: `₹${log.amount} added to your account`,
        sound: true,
        data: { type: 'sched_approved' },
        channelId: 'scheduled-expenses',
      },
      trigger: null,
    });
  } catch (e) {
    console.error('approveScheduled failed:', e);
  }
}

/**
 * Reject a scheduled expense.
 * @param {number|null} logId
 * @param {number|null} [schedId=null]
 * @param {string|null} [dateISO=null]
 */
export async function rejectScheduled(logId, schedId = null, dateISO = null) {
  await initDatabase();
  const db = getDatabase();
  let resolvedLogId = logId;

  try {
    if (!resolvedLogId && schedId && dateISO) {
      const existing = await db.getFirstAsync(
        `SELECT id FROM scheduled_expense_log 
         WHERE scheduled_expense_id = ? AND scheduled_date = ? 
         AND action IN ('pending', 'auto_created', 'approved', 'rejected')`,
        [schedId, dateISO]
      );
      if (existing) {
        resolvedLogId = existing.id;
      } else {
        const se = await db.getFirstAsync(`SELECT * FROM scheduled_expenses WHERE id = ?`, [schedId]);
        const result = await db.runAsync(
          `INSERT INTO scheduled_expense_log (scheduled_expense_id, scheduled_date, scheduled_time, action, amount)
           VALUES (?, ?, ?, 'pending', ?)`,
          [schedId, dateISO, se?.scheduled_time || '00:00', se?.amount || 0]
        );
        resolvedLogId = result.lastInsertRowId;
      }
    }

    if (!resolvedLogId) return;

    const log = await db.getFirstAsync(
      'SELECT * FROM scheduled_expense_log WHERE id = ?', [resolvedLogId]
    );
    if (!log || log.action !== 'pending') return;

    await db.runAsync(
      `UPDATE scheduled_expense_log SET action = 'rejected' WHERE id = ?`,
      [resolvedLogId]
    );

    const targetSchedId = schedId || log.scheduled_expense_id;
    if (targetSchedId && log.scheduled_date) {
      await db.runAsync(
        `UPDATE scheduled_expenses SET last_notified_date = ?, updated_at = datetime('now') WHERE id = ?`,
        [log.scheduled_date, targetSchedId]
      );
    }

    // ── Dismiss ALL approval notifications for this schedule from the drawer ──
    if (targetSchedId) {
      await dismissAllNotificationsForSchedule(targetSchedId);
    }

    if (log.notification_id) {
      await Notifications.cancelScheduledNotificationAsync(log.notification_id).catch(() => {});
      await Notifications.dismissNotificationAsync(log.notification_id).catch(() => {});
    }

    await Notifications.scheduleNotificationAsync({
      identifier: `sched_rejected_${resolvedLogId}`,
      content: {
        title: '❌ Expense rejected',
        body: `₹${log.amount} scheduled expense was rejected`,
        sound: false,
        data: { type: 'sched_rejected' },
        channelId: 'scheduled-expenses',
      },
      trigger: null,
    });
  } catch (e) {
    console.error('rejectScheduled failed:', e);
  }
}

export async function scheduleNotificationsForExpense(se) {
  // Cancel existing first to prevent duplicates
  await cancelNotificationsForExpense(se.id);

  let daysArray;
  try {
    daysArray = typeof se.days_of_week === 'string' ? JSON.parse(se.days_of_week) : se.days_of_week;
  } catch {
    daysArray = [];
  }
  if (!Array.isArray(daysArray)) return;
  const [hour, minute] = se.scheduled_time.split(':').map(Number);

  for (const day of daysArray) {
    // Day: 1=Sun...7=Sat → weekday: 1=Sun...7=Sat in expo-notifications
    await Notifications.scheduleNotificationAsync({
      identifier: `sched_trigger_${se.id}_day${day}`,
      content: {
        title: `💸 Scheduled: ${se.name}`,
        body: se.auto_create === 1
          ? `₹${se.amount} scheduled expense is due`
          : `₹${se.amount} scheduled expense is due. Tap to approve or reject`,
        sound: true,
        data: { 
          type: 'sched_trigger', 
          schedId: se.id,
          sched_id: se.id 
        },
        categoryIdentifier: se.auto_create === 0 ? 'SCHED_APPROVAL_ACTIONS' : undefined,
        channelId: 'scheduled-expenses',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: day,
        hour,
        minute,
        channelId: 'scheduled-expenses',
      },
    });
  }
}

export async function cancelNotificationsForExpense(schedId) {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const notif of scheduled) {
      if (notif.identifier.startsWith(`sched_trigger_${schedId}_`) ||
          notif.identifier.startsWith(`sched_pending_${schedId}_`)) {
        await Notifications.cancelScheduledNotificationAsync(notif.identifier).catch(() => {});
      }
    }
    // Also dismiss any delivered approval notifications for this schedule
    await dismissAllNotificationsForSchedule(schedId);
  } catch (e) {
    console.warn('cancelNotificationsForExpense failed:', e);
  }
}

export async function setupForegroundScheduledCheck() {
  try {
    await checkAndProcessScheduled();
  } catch (e) {
    console.warn('setupForegroundScheduledCheck failed:', e);
  }
}
