import {  DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts, DMSans_400Regular, DMSans_500Medium, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { Stack , useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, useRef, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LockScreen from './security/lock-screen';
import { isLockEnabled, shouldLockAfterBackground, recordBackground } from '../services/security/AppLockService';
import 'react-native-reanimated';
import { useColorScheme, View, AppState, AppStateStatus, LogBox } from 'react-native';
import { AppProvider } from '../context/AppContext';
import { ThemeProvider as CustomThemeProvider } from '../context/ThemeContext';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from 'react-error-boundary';
import { RootErrorFallback } from '../components/ErrorBoundary';
import { Colors } from '../constants/Theme';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { initDatabase } from '../services/database';
import { initNotifications } from '../services/notifications';
import { initializeNotificationManager } from '../services/notifications/NotificationManager';
import * as Notifications from 'expo-notifications';
import { runAutoPay } from '../services/emitracker/AutoPayEngine';
import { startPolling, stopPolling, registerBackgroundTask } from '../telegram/TelegramPoller';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { OnboardingTour } from '../components/OnboardingTour';
import { getUserDisplayName } from '../services/onboardingState';
import FloatingCoffeeButton from '../src/support/FloatingCoffeeButton';

// Ignore non-fatal library deprecation / Expo Go environment warnings
LogBox.ignoreLogs([
  'expo-background-fetch: This library is deprecated',
  '`Background Fetch` functionality is not available in Expo Go',
  'expo-notifications: Android Push notifications',
  '`expo-notifications` functionality is not fully supported in Expo Go',
  'setLayoutAnimationEnabledExperimental is currently a no-op in the New Architecture',
  '[expo-av]: Expo AV has been deprecated',
  'Due to changes in Androids permission requirements, Expo Go can no longer provide full access to the media library',
]);

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();


export default function RootLayout() {
  const _colorScheme = useColorScheme();
  const router = useRouter();

  const [fontsLoaded] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
  });

  const [isLocked, setIsLocked] = useState(false);
  const [lockChecked, setLockChecked] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showUserName, setShowUserName] = useState(false);
  const appStateRef = useRef<AppStateStatus>('active');

  // Check lock on mount
  useEffect(() => {
    const checkLock = async () => {
      const enabled = await isLockEnabled();
      if (enabled) {
        setIsLocked(true);
      }
      setLockChecked(true);

      try {
        const complete = await AsyncStorage.getItem('onboarding_complete_v1');
        if (complete !== 'true') {
          setShowOnboarding(true);
        } else {
          // Onboarding already done — check if user has entered their name
          const existingName = await getUserDisplayName();
          if (!existingName) {
            setShowUserName(true);
          }
        }
      } catch (e) {
        console.warn('Failed to check onboarding:', e);
      }
    };
    checkLock();
  }, []);

  // Navigate to user-name screen if needed
  useEffect(() => {
    if (showUserName && lockChecked && fontsLoaded) {
      router.push('/user-name' as any);
      setShowUserName(false); // prevent re-navigation
    }
  }, [showUserName, lockChecked, fontsLoaded, router]);

  // AppState listener
  useEffect(() => {
    const appStateSub = AppState.addEventListener('change', async (nextState: AppStateStatus) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;

      if (nextState === 'background' || nextState === 'inactive') {
        await recordBackground();
      }

      if (nextState === 'active' && (prev === 'background' || prev === 'inactive')) {
        const shouldLock = await shouldLockAfterBackground();
        if (shouldLock) {
          setIsLocked(true);
        }
        
        try {
          const { checkAndProcessScheduled } = await import('../src/scheduled/ScheduledExpenseEngine');
          await checkAndProcessScheduled();
        } catch (e) {
          console.warn('Failed to process scheduled expenses on foreground:', e);
        }
      }
    });
    return () => appStateSub.remove();
  }, []);

  useEffect(() => {
    async function prepare() {
      // 1. Critical Database Initialization
      try {
        await initDatabase();
      } catch (e) {
        console.error('Critical Database initialization error:', e);
      }

      // 2. Non-Critical Service Initializations
      try {
        await initNotifications();
        await initializeNotificationManager();
        // Run AutoPay for EMI payments
        await runAutoPay();

        // Start Telegram polling (silently fails if not linked)
        startPolling();
        // Register background task (silently fails if package not installed)
        registerBackgroundTask();

        // Register and run scheduled expense check immediately
        try {
          const { registerScheduledExpenseTask, registerBackgroundNotificationTask, checkAndProcessScheduled } = await import('../src/scheduled/ScheduledExpenseEngine');
          await registerScheduledExpenseTask();
          await registerBackgroundNotificationTask();
          await checkAndProcessScheduled();
          
          // Foreground polling for scheduled expenses
          setInterval(async () => {
            if (appStateRef.current === 'active') {
              try {
                await checkAndProcessScheduled();
              } catch (e) {}
            }
          }, 60000);
        } catch (e) {
          console.warn('Failed to register scheduled expense task:', e);
        }

        // Check and fire growth notifications (payday/month-end only)
        try {
          const { checkAndFireGrowthNotifications } = await import('../services/notifications/GrowthNotifications');
          await checkAndFireGrowthNotifications();
        } catch (e) {
          console.warn('Failed to setup growth notifications:', e);
        }
      } catch (e) {
        console.warn('Error initializing non-critical app services:', e);
      }
    }

    prepare();

    return () => {
      stopPolling();
    };
  }, []);

  // ── Splash screen hide (font-dependent) ──────────────────────────────────
  useEffect(() => {
    const prepare = async () => {
      try {
        // Initialize notifications
      } catch (e) {
        console.warn(e);
      } finally {
        if (fontsLoaded) {
          await SplashScreen.hideAsync();
        }
      }
    };

    if (fontsLoaded) {
      prepare();
    }
  }, [fontsLoaded]);

  // ── Notification response handler ─────────────────────────────────────────
  // IMPORTANT: Registered with [] dependency — NOT gated on fontsLoaded.
  // This ensures approve/reject actions work even during cold-start before
  // fonts finish loading. A routerRef is used to safely access the latest
  // router instance without creating a stale closure.
  const routerRef = useRef(router);
  useEffect(() => { routerRef.current = router; }, [router]);

  const handleNotificationResponse = useCallback(async (response: Notifications.NotificationResponse) => {
    const data = response.notification.request.content.data as any;
    const actionId = response.actionIdentifier;

    // Handle quick-add inline reply (Android)
    if (actionId === 'QUICK_ADD') {
      const userText = response.userText || '';
      const match = userText.match(/^(\d+\.?\d*)\s*(.*)?$/);
      if (match) {
        const amount = match[1];
        const categoryHint = (match[2] || '').trim();
        routerRef.current.push({
          pathname: '/(tabs)/add',
          params: { prefill_amount: amount, prefill_description: categoryHint }
        });
      } else {
        routerRef.current.push('/(tabs)/add');
      }
      return;
    }

    // ── Scheduled expense approve/reject/edit (no app-open required) ─────────
    if (actionId.startsWith('SCHED_APPROVE') || actionId === 'SCHED_APPROVE') {
      const logId = data.logId || null;
      const schedId = data.schedId;
      const dateISO = data.scheduledDate || new Date().toISOString().split('T')[0];
      try {
        const { approveScheduled } = await import('../src/scheduled/ScheduledExpenseEngine');
        await approveScheduled(logId, schedId, dateISO);
      } catch (e) {
        console.error('Approve scheduled failed:', e);
      }
      return;
    }

    if (actionId.startsWith('SCHED_REJECT') || actionId === 'SCHED_REJECT') {
      const logId = data.logId || null;
      const schedId = data.schedId;
      const dateISO = data.scheduledDate || new Date().toISOString().split('T')[0];
      try {
        const { rejectScheduled } = await import('../src/scheduled/ScheduledExpenseEngine');
        await rejectScheduled(logId, schedId, dateISO);
      } catch (e) {
        console.error('Reject scheduled failed:', e);
      }
      return;
    }

    if (actionId.startsWith('SCHED_EDIT') || actionId === 'SCHED_EDIT') {
      const schedId = data.schedId;
      const logId = data.logId || null;
      if (schedId) {
        routerRef.current.push(`/scheduled-expenses/add?id=${schedId}` as any);
      } else if (logId) {
        routerRef.current.push({
          pathname: '/(tabs)/add',
          params: { sched_log_id: String(logId) }
        });
      }
      return;
    }

    switch (actionId) {
      case 'MARK_PAID':
        routerRef.current.push({
          pathname: '/(tabs)/add',
          params: {
            prefill_amount: data.itemAmount ? String(data.itemAmount) : '',
            prefill_category: data.itemCategory ? String(data.itemCategory) : 'Other',
            prefill_description: data.itemName ? String(data.itemName) : '',
            prefill_account_id: data.itemAccountId ? String(data.itemAccountId) : '',
            from_notification: 'mark_paid',
            item_id: data.itemId ? String(data.itemId) : '',
            item_type: data.itemType ? String(data.itemType) : '',
          }
        });
        break;

      case 'REMIND_LATER':
      case 'SNOOZE_1H':
        try {
          const { scheduleSnoozeNotification } = await import('../services/paymentNotifications');
          await scheduleSnoozeNotification(
            data,
            response.notification.request.content.title || '',
            response.notification.request.content.body || ''
          );
        } catch (e) {
          console.error('Failed to snooze notification', e);
        }
        break;

      case 'ADD_EXPENSE':
        routerRef.current.push('/(tabs)/add');
        break;

      case 'ADD_INCOME':
        routerRef.current.push('/add-income');
        break;

      case 'VIEW_TODAY':
        routerRef.current.push('/(tabs)/calendar');
        break;

      case 'FULL_REPORT':
        routerRef.current.push('/(tabs)/analytics');
        break;

      case 'ADD_MISSING':
        routerRef.current.push('/(tabs)/add');
        break;

      default:
        if (data?.type === 'sched_trigger') {
          try {
            const { checkAndProcessScheduled } = await import('../src/scheduled/ScheduledExpenseEngine');
            await checkAndProcessScheduled();
          } catch (e) {}
          routerRef.current.push('/scheduled-expenses');
          break;
        }
        if (typeof data?.screen === 'string') {
          // @ts-ignore
          routerRef.current.push(data.screen);
        }
    }
  }, []);

  // Register notification response listener EARLY — no font dependency.
  // This ensures action buttons (approve/reject) work during cold-start.
  useEffect(() => {
    const notifSub = Notifications.addNotificationResponseReceivedListener(handleNotificationResponse);
    // Process any response that opened the app from killed/suspended state
    Notifications.getLastNotificationResponseAsync().then(response => {
      if (response) {
        handleNotificationResponse(response);
      }
    }).catch(() => {});

    return () => {
      notifSub.remove();
    };
  }, [handleNotificationResponse]);

  if (!lockChecked || !fontsLoaded) {
    return null;
  }

  if (isLocked) {
    return (
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.gray[50] }}>
        <ExpoStatusBar style="dark" translucent backgroundColor="transparent" />
        <LockScreen onUnlock={async () => {
          const { recordUnlock } = await import('../services/security/AppLockService');
          await recordUnlock();
          setIsLocked(false);
        }} />
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.gray[50] }}>
      <QueryClientProvider client={queryClient}>
        <AppProvider>
          <CustomThemeProvider>
            <SafeAreaProvider style={{ flex: 1, backgroundColor: Colors.gray[50] }}>
            {/* Force DefaultTheme per absolute rules (light theme only) */}
            <ThemeProvider value={DefaultTheme}>
              <View style={{ flex: 1, backgroundColor: Colors.gray[50] }}>
                <ExpoStatusBar style="dark" translucent backgroundColor="transparent" />
                <ErrorBoundary
                  FallbackComponent={RootErrorFallback}
                  onReset={() => {
                    router.replace('/');
                  }}
                >
                  <Stack screenOptions={{ headerShown: false, animation: 'none', gestureEnabled: true }}>
                    <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                    <Stack.Screen name="theme-settings" options={{ headerShown: false }} />
                    <Stack.Screen name="budgets" options={{ headerShown: false }} />
                    <Stack.Screen name="add-transfer" options={{ headerShown: false, gestureEnabled: false }} />
                    <Stack.Screen name="add-income" options={{ headerShown: false, gestureEnabled: false }} />
                    <Stack.Screen name="edit-transaction" options={{ headerShown: false, gestureEnabled: false }} />
                    <Stack.Screen name="transaction-detail" options={{ headerShown: false }} />
                  <Stack.Screen name="manage-categories" options={{ headerShown: false }} />
                  <Stack.Screen name="manage-income-sources" options={{ headerShown: false }} />
                  <Stack.Screen name="data-cleanup" options={{ headerShown: false }} />
                  <Stack.Screen name="savings-goals" options={{ headerShown: false }} />
                  <Stack.Screen name="cash-flow" options={{ headerShown: false }} />
                  <Stack.Screen name="financial-report" options={{ headerShown: false }} />
                  <Stack.Screen name="reports/index" options={{ headerShown: false }} />
                  <Stack.Screen name="reports/daily" options={{ headerShown: false }} />
                  <Stack.Screen name="reports/weekly" options={{ headerShown: false }} />
                  <Stack.Screen name="reports/monthly" options={{ headerShown: false }} />
                  <Stack.Screen name="account-detail" options={{ headerShown: false }} />
                  <Stack.Screen name="category-detail" options={{ headerShown: false }} />
                  <Stack.Screen name="income-breakdown" options={{ headerShown: false }} />
                  <Stack.Screen name="debt-calculator" options={{ headerShown: false }} />
                  <Stack.Screen name="debt-tracker/index" options={{ headerShown: false }} />
                  <Stack.Screen name="debt-tracker/add" options={{ headerShown: false }} />
                  <Stack.Screen name="debt-tracker/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="debt-tracker/edit/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="debts/index" options={{ headerShown: false }} />
                  <Stack.Screen name="debts/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="emi-tracker/index" options={{ headerShown: false }} />
                  <Stack.Screen name="emi-tracker/add" options={{ headerShown: false }} />
                  <Stack.Screen name="emi-tracker/detail" options={{ headerShown: false }} />
                  <Stack.Screen name="books/index" options={{ headerShown: false }} />
                  <Stack.Screen name="books/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="bill-splitter/index" options={{ headerShown: false }} />
                  <Stack.Screen name="bill-splitter/manage-group" options={{ headerShown: false }} />
                  <Stack.Screen name="bill-splitter/group-details" options={{ headerShown: false }} />
                  <Stack.Screen name="bill-splitter/add-group-expense" options={{ headerShown: false }} />
                  <Stack.Screen name="chit-funds/index" options={{ headerShown: false }} />
                  <Stack.Screen name="chit-funds/add" options={{ headerShown: false }} />
                  <Stack.Screen name="chit-funds/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="chit-funds/edit/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="notification-settings/index" options={{ headerShown: false }} />
                  <Stack.Screen name="manage-accounts" options={{ headerShown: false }} />
                  <Stack.Screen name="telegram-settings" options={{ headerShown: false }} />
                  <Stack.Screen name="security/lock-screen" options={{ headerShown: false }} />
                  <Stack.Screen name="security/app-lock-settings" options={{ headerShown: false }} />
                  <Stack.Screen name="security/setup-pin" options={{ headerShown: false }} />
                  <Stack.Screen name="tax-planner/index" options={{ headerShown: false }} />
                  <Stack.Screen name="tax-planner/add-deduction" options={{ headerShown: false }} />
                  <Stack.Screen name="future-calendar/index" options={{ headerShown: false }} />
                  <Stack.Screen name="sinking-funds/index" options={{ headerShown: false }} />
                  <Stack.Screen name="sinking-funds/add" options={{ headerShown: false }} />
                  <Stack.Screen name="scheduled-expenses/index" options={{ headerShown: false }} />
                  <Stack.Screen name="scheduled-expenses/add" options={{ headerShown: false }} />
                  <Stack.Screen name="scheduled-expenses/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="upcoming-bills/index" options={{ headerShown: false }} />
                  <Stack.Screen name="upcoming-bills/add" options={{ headerShown: false }} />
                  <Stack.Screen name="quick-guide" options={{ headerShown: false }} />
                  <Stack.Screen name="user-name" options={{ headerShown: false }} />
                  <Stack.Screen name="certificate" options={{ headerShown: false }} />
                  <Stack.Screen name="support/coffee" options={{ headerShown: false }} />
                  <Stack.Screen name="coffee" options={{ headerShown: false }} />
                  <Stack.Screen name="+not-found" />
                </Stack>
                <OnboardingTour 
                  visible={showOnboarding} 
                  onClose={async () => {
                    setShowOnboarding(false);
                    // After tour completes, check if user needs to enter name
                    try {
                      const existingName = await getUserDisplayName();
                      if (!existingName) {
                        setShowUserName(true);
                      }
                    } catch (e) {
                      console.warn('Failed to check user name after onboarding:', e);
                    }
                  }} 
                />
                <FloatingCoffeeButton forceHide={showOnboarding} />
              </ErrorBoundary>
            </View>
          </ThemeProvider>
        </SafeAreaProvider>
      </CustomThemeProvider>
    </AppProvider>
  </QueryClientProvider>
</GestureHandlerRootView>
);
}
