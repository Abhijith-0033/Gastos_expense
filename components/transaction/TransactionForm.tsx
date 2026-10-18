import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, BackHandler, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, Sparkles, Repeat, Check, SlidersHorizontal, Clock } from 'lucide-react-native';
import { format, addDays, addMonths, addYears } from 'date-fns';
import { useRouter } from 'expo-router';

// Subcomponents
import { TypeSelector, TransactionType } from './TypeSelector';
import { AmountDisplay } from './AmountDisplay';
import { AmountShortcuts } from './AmountShortcuts';
import { InlineAmountSuggestions } from './InlineAmountSuggestions';
import { RunningTotal } from './RunningTotal';
import { FieldChips } from './FieldChips';
import { FieldCompletionBar } from './FieldCompletionBar';
import { TransactionKeypad } from './TransactionKeypad';

// Sheets
import { DatePickerSheet } from './sheets/DatePickerSheet';
import { AccountPickerSheet } from './sheets/AccountPickerSheet';
import { NoteSheet } from './sheets/NoteSheet';
import { IncomeSourceSheet } from './sheets/IncomeSourceSheet';
import { SmartSuggestionsSheet } from './sheets/SmartSuggestionsSheet';
import { CategoryPicker } from '../CategoryPicker';
import { SuccessAnimation } from '../SuccessAnimation';
import { ConfirmActionSheet } from '../ConfirmActionSheet';
import { ConfirmSheet } from '../shared/ConfirmSheet';

import { Colors, Typography, Layout } from '../../constants/Theme';

export type RecurrencePeriodType = 'weekly' | 'monthly' | 'yearly' | 'custom';
export type RecurrenceUnitType = 'days' | 'weeks' | 'months';

export interface TransactionFormProps {
  initialType: TransactionType;
  allowTypeSwitch?: boolean;

  // Data from parent
  accounts: any[];
  categories?: any[];
  incomeSources?: any[];

  // State
  display: string;
  setDisplay: (val: string | ((prev: string) => string)) => void;
  description: string;
  setDescription: (val: string) => void;
  selectedAccount?: any | null;
  setSelectedAccount?: (val: any) => void;
  fromAccount?: any | null;
  setFromAccount?: (val: any) => void;
  toAccount?: any | null;
  setToAccount?: (val: any) => void;
  category?: string;
  setCategory?: (val: string) => void;
  subcategory?: string;
  setSubcategory?: (val: string) => void;
  date: Date;
  setDate: (val: Date) => void;
  errors?: Record<string, string>;

  // Callbacks
  onSave: () => void;
  onClose: () => void;
  onTypeChange?: (type: TransactionType) => void;
  onCategorySelected?: (category: string, subcategory: string) => void;

  // Modals & Overlay state from parent
  isSubmitting?: boolean;
  showSuccess?: boolean;
  onSuccessFinish?: () => void;
  successMessage?: string;

  // Duplicate Warning State
  showDuplicateWarning?: boolean;
  duplicateTransaction?: any;
  onDuplicateCancel?: () => void;
  onDuplicateSaveAnyway?: () => void;

  // Income source
  selectedSourceIcon?: string;
  setSelectedSourceIcon?: (val: string) => void;
  incomeSubcategory?: string;
  setIncomeSubcategory?: (val: string | undefined) => void;

  // Smart suggestions
  suggestions?: any[];
  onSelectSuggestion?: (sug: any) => void;

  // Recurring Expense State
  isRecurring?: boolean;
  setIsRecurring?: (val: boolean) => void;
  recurrencePeriod?: RecurrencePeriodType;
  setRecurrencePeriod?: (val: RecurrencePeriodType) => void;
  customRecurrenceValue?: string;
  setCustomRecurrenceValue?: (val: string) => void;
  customRecurrenceUnit?: RecurrenceUnitType;
  setCustomRecurrenceUnit?: (val: RecurrenceUnitType) => void;
}

const TYPE_COLORS: Record<TransactionType, string> = {
  expense: Colors.danger[600] || '#E03131',
  income: Colors.success[600] || '#2F9E44',
  transfer: Colors.primary[600] || '#1C7ED6',
};

const SCREEN_TINT: Record<TransactionType, string> = {
  expense: 'rgba(224, 49, 49, 0.03)',
  income: 'rgba(47, 158, 68, 0.03)',
  transfer: 'rgba(28, 126, 214, 0.03)',
};

export const TransactionForm: React.FC<TransactionFormProps> = ({
  initialType,
  allowTypeSwitch = true,
  accounts,
  categories = [],
  incomeSources = [],
  display,
  setDisplay,
  description,
  setDescription,
  selectedAccount,
  setSelectedAccount,
  fromAccount,
  setFromAccount,
  toAccount,
  setToAccount,
  category = '',
  setCategory,
  subcategory = '',
  setSubcategory,
  date,
  setDate,
  errors = {},
  onSave,
  onClose,
  onTypeChange,
  onCategorySelected,
  isSubmitting = false,
  showSuccess = false,
  onSuccessFinish,
  successMessage = 'Transaction Saved!',
  showDuplicateWarning = false,
  duplicateTransaction,
  onDuplicateCancel,
  onDuplicateSaveAnyway,
  incomeSubcategory,
  setIncomeSubcategory,
  suggestions = [],
  onSelectSuggestion,
  isRecurring,
  setIsRecurring,
  recurrencePeriod,
  setRecurrencePeriod,
  customRecurrenceValue,
  setCustomRecurrenceValue,
  customRecurrenceUnit,
  setCustomRecurrenceUnit,
}) => {
  const router = useRouter();
  const activeType = initialType;
  const typeColor = TYPE_COLORS[activeType];

  // Recurring state (supports controlled or internal fallback)
  const [internalIsRecurring, setInternalIsRecurring] = useState(false);
  const [internalPeriod, setInternalPeriod] = useState<RecurrencePeriodType>('monthly');
  const [internalCustomValue, setInternalCustomValue] = useState('15');
  const [internalCustomUnit, setInternalCustomUnit] = useState<RecurrenceUnitType>('days');

  const recurringActive = isRecurring !== undefined ? isRecurring : internalIsRecurring;
  const setRecurringActive = setIsRecurring || setInternalIsRecurring;

  const activePeriod = recurrencePeriod !== undefined ? recurrencePeriod : internalPeriod;
  const setActivePeriod = setRecurrencePeriod || setInternalPeriod;

  const activeCustomValue = customRecurrenceValue !== undefined ? customRecurrenceValue : internalCustomValue;
  const setActiveCustomValue = setCustomRecurrenceValue || setInternalCustomValue;

  const activeCustomUnit = customRecurrenceUnit !== undefined ? customRecurrenceUnit : internalCustomUnit;
  const setActiveCustomUnit = setCustomRecurrenceUnit || setInternalCustomUnit;

  const previewRecurrenceInfo = useMemo(() => {
    const baseDate = date || new Date();
    if (activePeriod === 'weekly') {
      const nextDate = addDays(baseDate, 7);
      return {
        detail: `Next bill due on ${format(nextDate, 'EEEE, MMM d, yyyy')}`,
      };
    }
    if (activePeriod === 'monthly') {
      const nextDate = addMonths(baseDate, 1);
      return {
        detail: `Next bill due on ${format(nextDate, 'EEEE, MMM d, yyyy')}`,
      };
    }
    if (activePeriod === 'yearly') {
      const nextDate = addYears(baseDate, 1);
      return {
        detail: `Next bill due on ${format(nextDate, 'EEEE, MMM d, yyyy')}`,
      };
    }
    const count = parseInt(activeCustomValue, 10) || 1;
    let nextDate = new Date(baseDate);
    if (activeCustomUnit === 'days') {
      nextDate = addDays(nextDate, count);
    } else if (activeCustomUnit === 'weeks') {
      nextDate = addDays(nextDate, count * 7);
    } else {
      nextDate = addMonths(nextDate, count);
    }
    const unitLabel = count === 1 
      ? (activeCustomUnit === 'days' ? 'day' : activeCustomUnit === 'weeks' ? 'week' : 'month') 
      : activeCustomUnit;
    return {
      detail: `Repeats every ${count} ${unitLabel} • Next due on ${format(nextDate, 'EEEE, MMM d, yyyy')}`,
    };
  }, [date, activePeriod, activeCustomValue, activeCustomUnit]);

  // Unsaved changes dirty state & standard ConfirmSheet modal guard
  const [showDiscardSheet, setShowDiscardSheet] = useState(false);

  const isDirty = useMemo(() => {
    const hasAmount = display && display !== '0' && display.trim() !== '';
    const hasDesc = description && description.trim() !== '';
    const hasCategory = Boolean(category && category.trim() !== '' && category !== 'Other');
    return Boolean(hasAmount || hasDesc || hasCategory);
  }, [display, description, category]);

  const handleClose = useCallback(() => {
    if (isDirty) {
      setShowDiscardSheet(true);
    } else {
      onClose();
    }
  }, [isDirty, onClose]);

  useEffect(() => {
    const backAction = () => {
      if (isDirty) {
        setShowDiscardSheet(true);
        return true;
      }
      return false;
    };

    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [isDirty]);

  // Sheet Visibilities
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showAccountPicker, setShowAccountPicker] = useState(false);
  const [showFromAccountPicker, setShowFromAccountPicker] = useState(false);
  const [showToAccountPicker, setShowToAccountPicker] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [showNoteSheet, setShowNoteSheet] = useState(false);
  const [showIncomeSourceSheet, setShowIncomeSourceSheet] = useState(false);
  const [showSmartSuggestions, setShowSmartSuggestions] = useState(false);

  // Expression evaluation state
  const [expressionText, setExpressionText] = useState('');
  const [activeOperator, setActiveOperator] = useState<string | null>(null);

  // -------------------------------------------------------------
  // Keypad Handlers
  // -------------------------------------------------------------
  const evaluateExpression = (val: string): number => {
    try {
      const sanitized = val.replace(/×/g, '*').replace(/÷/g, '/');
      const result = Function(`'use strict'; return (${sanitized})`)();
      if (typeof result === 'number' && !isNaN(result) && isFinite(result)) {
        return Math.max(0, Math.round(result * 100) / 100);
      }
    } catch (_e) {}
    return 0;
  };

  const handleKeyPress = (val: string) => {
    if (['+', '-', '*', '/'].includes(val)) {
      setActiveOperator(val);
      setDisplay((prev) => {
        if (!prev || prev === '0') return prev;
        const lastChar = prev.slice(-1);
        if (['+', '-', '*', '/'].includes(lastChar)) {
          return prev.slice(0, -1) + val;
        }
        return prev + val;
      });
      return;
    }

    setDisplay((prev) => {
      if (prev === '0') return val;
      return prev + val;
    });

    if (activeOperator) {
      setExpressionText(display + val);
    }
  };

  const handleDelete = () => {
    setDisplay((prev) => {
      if (prev.length <= 1) return '0';
      const next = prev.slice(0, -1);
      if (!['+', '-', '*', '/'].some((op) => next.includes(op))) {
        setActiveOperator(null);
        setExpressionText('');
      }
      return next;
    });
  };

  const handleClear = () => {
    setDisplay('0');
    setActiveOperator(null);
    setExpressionText('');
  };

  const handleEvaluate = () => {
    if (['+', '-', '*', '/'].some((op) => display.includes(op))) {
      const evaluated = evaluateExpression(display);
      setDisplay(evaluated.toString());
      setActiveOperator(null);
      setExpressionText('');
    }
  };

  const handleSwapAccounts = React.useCallback(() => {
    if (setFromAccount && setToAccount) {
      const temp = fromAccount;
      setFromAccount(toAccount);
      setToAccount(temp);
    }
  }, [fromAccount, toAccount, setFromAccount, setToAccount]);

  // -------------------------------------------------------------
  // Validation / Completion Check
  // -------------------------------------------------------------
  const numericAmount = parseFloat(display);
  const isAmountValid = !isNaN(numericAmount) && numericAmount > 0;

  let filledCount = 0;
  let totalRequired = 3;

  if (activeType === 'expense') {
    totalRequired = 3;
    if (isAmountValid) filledCount++;
    if (selectedAccount) filledCount++;
    if (category) filledCount++;
  } else if (activeType === 'income') {
    totalRequired = 2;
    if (isAmountValid) filledCount++;
    if (selectedAccount) filledCount++;
  } else if (activeType === 'transfer') {
    totalRequired = 3;
    if (isAmountValid) filledCount++;
    if (fromAccount) filledCount++;
    if (toAccount) filledCount++;
  }

  const canSave = filledCount >= totalRequired;

  // -------------------------------------------------------------
  // Type Switch Handler
  // -------------------------------------------------------------
  const handleTypeChange = (newType: TransactionType) => {
    if (newType === activeType) return;
    if (onTypeChange) {
      onTypeChange(newType);
    } else {
      if (newType === 'expense') router.replace('/(tabs)/add');
      else if (newType === 'income') router.replace('/add-income');
      else if (newType === 'transfer') router.replace('/add-transfer');
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: SCREEN_TINT[activeType] }]}>
      <View style={styles.container}>
        {/* Header Row */}
        <View style={styles.header}>
          <Pressable onPress={handleClose} style={styles.closeBtn} hitSlop={10}>
            <X size={22} color={Colors.gray[700]} />
          </Pressable>
          <Text style={styles.headerTitle}>
            {activeType === 'expense' ? 'Add Expense' : activeType === 'income' ? 'Add Income' : 'Transfer Money'}
          </Text>
          <Pressable
            onPress={() => setShowSmartSuggestions(true)}
            style={styles.sparkleBtn}
            hitSlop={10}
          >
            <Sparkles size={20} color={typeColor} />
          </Pressable>
        </View>

        {/* Scrollable Context (Top Section) */}
        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Type Selector */}
          <TypeSelector
            activeType={activeType}
            onTypeChange={handleTypeChange}
            typeColor={typeColor}
          />

          {/* Amount Display */}
          <AmountDisplay
            display={display}
            typeColor={typeColor}
            expressionText={expressionText}
            hasError={!!errors.amount}
            errorMessage={errors.amount}
          />

          {/* Amount Shortcuts (visible when amount === 0) */}
          <AmountShortcuts
            visible={display === '0'}
            onSelect={(val) => setDisplay(val)}
          />

          {/* Smart Suggestions Bar (exact amount match) */}
          {suggestions && suggestions.length > 0 && (
            <View style={styles.smartSuggestionsContainer}>
              <View style={styles.smartSuggestionsHeader}>
                <Sparkles size={13} color={typeColor} />
                <Text style={[styles.smartSuggestionsLabel, { color: typeColor }]}>
                  Suggested for ₹{display}:
                </Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.smartSuggestionsScroll}
              >
                {suggestions.map((sug, idx) => (
                  <Pressable
                    key={idx}
                    style={styles.smartSuggestionChip}
                    onPress={() => onSelectSuggestion && onSelectSuggestion(sug)}
                  >
                    <Text style={styles.smartSuggestionChipText}>
                      {sug.category}{sug.subcategory ? ` · ${sug.subcategory}` : ''}
                    </Text>
                    {sug.accountName ? (
                      <Text style={styles.smartSuggestionChipAccount}>({sug.accountName})</Text>
                    ) : null}
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Inline Amount Suggestions (visible when user enters amount) */}
          <InlineAmountSuggestions
            display={display}
            typeColor={typeColor}
            onApplySuggestion={(sug) => {
              setDisplay(sug.amount.toString());
              if (sug.category && setCategory) setCategory(sug.category);
              if (sug.subcategory && setSubcategory) setSubcategory(sug.subcategory);
              if (sug.accountId && accounts.length > 0) {
                const matchedAcc = accounts.find((a) => a.id === sug.accountId);
                if (matchedAcc && setSelectedAccount) setSelectedAccount(matchedAcc);
              }
              if (sug.description) setDescription(sug.description);
            }}
          />

          {/* Running Total */}
          <RunningTotal
            type={activeType}
            accountBalance={fromAccount?.balance ?? selectedAccount?.balance}
          />

          {/* Field Chips */}
          <FieldChips
            type={activeType}
            typeColor={typeColor}
            date={date}
            account={selectedAccount}
            fromAccount={fromAccount}
            toAccount={toAccount}
            category={category}
            subcategory={subcategory}
            description={description}
            incomeSource={subcategory}
            incomeSubcategory={incomeSubcategory}
            errors={errors}
            onDatePress={() => setShowDatePicker(true)}
            onAccountPress={() => setShowAccountPicker(true)}
            onFromAccountPress={() => setShowFromAccountPicker(true)}
            onToAccountPress={() => setShowToAccountPicker(true)}
            onSwapAccounts={handleSwapAccounts}
            onCategoryPress={() => setShowCategoryPicker(true)}
            onNotePress={() => setShowNoteSheet(true)}
            onIncomeSourcePress={() => setShowIncomeSourceSheet(true)}
          />

          {/* Recurring Expense Checkbox & Period Selector (Expense Only) */}
          {activeType === 'expense' && (
            <View style={styles.recurringContainer}>
              <Pressable
                style={styles.recurringCheckboxRow}
                onPress={() => setRecurringActive(!recurringActive)}
                hitSlop={8}
              >
                <View
                  style={[
                    styles.checkboxBox,
                    recurringActive && { backgroundColor: typeColor, borderColor: typeColor },
                  ]}
                >
                  {recurringActive && <Check size={13} color={Colors.white} strokeWidth={3} />}
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.recurringTitle}>Recurring Expense</Text>
                  <Text style={styles.recurringSubtitle}>
                    Auto-schedule in Upcoming Bills & Calendar
                  </Text>
                </View>
                <Repeat size={16} color={recurringActive ? typeColor : Colors.gray[400]} />
              </Pressable>

              {recurringActive && (
                <View style={styles.recurrencePeriodSection}>
                  <Text style={styles.recurrencePeriodLabel}>RECURRENCE FREQUENCY</Text>
                  <View style={styles.recurrencePillRow}>
                    {(['weekly', 'monthly', 'yearly', 'custom'] as const).map((period) => {
                      const isSelected = activePeriod === period;
                      const label =
                        period === 'weekly'
                          ? 'Weekly'
                          : period === 'monthly'
                          ? 'Monthly'
                          : period === 'yearly'
                          ? 'Yearly'
                          : 'Custom';
                      return (
                        <Pressable
                          key={period}
                          style={[
                            styles.recurrencePill,
                            isSelected && { backgroundColor: typeColor, borderColor: typeColor },
                          ]}
                          onPress={() => setActivePeriod(period)}
                        >
                          <Text
                            style={[
                              styles.recurrencePillText,
                              isSelected && { color: Colors.white, fontFamily: Typography.family.bold },
                            ]}
                          >
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* Custom Manual Recurrence Configuration */}
                  {activePeriod === 'custom' && (
                    <View style={styles.customRecurrenceBox}>
                      <View style={styles.customRecurrenceHeader}>
                        <Text style={styles.customRecurrenceLabel}>REPEAT EVERY</Text>
                        <SlidersHorizontal size={13} color={Colors.gray[500]} />
                      </View>

                      <View style={styles.customInputRow}>
                        <TextInput
                          style={[styles.customNumberInput, { borderColor: typeColor }]}
                          value={activeCustomValue}
                          onChangeText={(t) => setActiveCustomValue(t.replace(/[^0-9]/g, ''))}
                          keyboardType="number-pad"
                          maxLength={3}
                          selectTextOnFocus
                          placeholder="15"
                          placeholderTextColor={Colors.gray[400]}
                        />

                        <View style={styles.customUnitPills}>
                          {(['days', 'weeks', 'months'] as const).map((unit) => {
                            const isUnitSelected = activeCustomUnit === unit;
                            const unitLabel = unit === 'days' ? 'Days' : unit === 'weeks' ? 'Weeks' : 'Months';
                            return (
                              <Pressable
                                key={unit}
                                style={[
                                  styles.customUnitPill,
                                  isUnitSelected && { backgroundColor: typeColor, borderColor: typeColor },
                                ]}
                                onPress={() => setActiveCustomUnit(unit)}
                              >
                                <Text
                                  style={[
                                    styles.customUnitPillText,
                                    isUnitSelected && { color: Colors.white, fontFamily: Typography.family.bold },
                                  ]}
                                >
                                  {unitLabel}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>

                      {/* Quick Presets */}
                      <View style={styles.quickPresetsRow}>
                        {[
                          { label: '15 Days', val: '15', unit: 'days' as const },
                          { label: '28 Days (Recharge)', val: '28', unit: 'days' as const },
                          { label: '45 Days', val: '45', unit: 'days' as const },
                          { label: '3 Months (Quarterly)', val: '3', unit: 'months' as const },
                          { label: '6 Months (Half-yearly)', val: '6', unit: 'months' as const },
                        ].map((preset) => {
                          const isMatch = activeCustomValue === preset.val && activeCustomUnit === preset.unit;
                          return (
                            <Pressable
                              key={preset.label}
                              style={[
                                styles.quickPresetChip,
                                isMatch && { backgroundColor: Colors.primary[100], borderColor: Colors.primary[400] },
                              ]}
                              onPress={() => {
                                setActiveCustomValue(preset.val);
                                setActiveCustomUnit(preset.unit);
                              }}
                            >
                              <Text
                                style={[
                                  styles.quickPresetText,
                                  isMatch && { color: Colors.primary[700], fontFamily: Typography.family.bold },
                                ]}
                              >
                                {preset.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  {/* Dynamic Next Occurrence Badge */}
                  <View style={styles.recurrencePreviewBadge}>
                    <Clock size={12} color={typeColor} />
                    <Text style={[styles.recurrencePreviewText, { color: Colors.gray[700] }]}>
                      {previewRecurrenceInfo.detail}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          )}

          {/* Progress / Completion Dots */}
          <FieldCompletionBar
            typeColor={typeColor}
            filledCount={filledCount}
            totalRequired={totalRequired}
          />
        </ScrollView>

        {/* Bottom Keypad */}
        <TransactionKeypad
          onPress={handleKeyPress}
          onDelete={handleDelete}
          onClear={handleClear}
          onEvaluate={handleEvaluate}
          onSubmit={() => {
            handleEvaluate();
            onSave();
          }}
          typeColor={typeColor}
          canSave={canSave}
          disabled={isSubmitting}
          activeOperator={activeOperator}
        />

        {/* ------------------------------------------------------------- */}
        {/* Sheets & Overlays */}
        {/* ------------------------------------------------------------- */}
        <DatePickerSheet
          visible={showDatePicker}
          onClose={() => setShowDatePicker(false)}
          selectedDate={date}
          onSelectDate={setDate}
          typeColor={typeColor}
        />

        {/* Account Pickers */}
        {setSelectedAccount && (
          <AccountPickerSheet
            visible={showAccountPicker}
            onClose={() => setShowAccountPicker(false)}
            accounts={accounts}
            selectedAccountId={selectedAccount?.id}
            onSelect={setSelectedAccount}
            typeColor={typeColor}
          />
        )}

        {setFromAccount && (
          <AccountPickerSheet
            visible={showFromAccountPicker}
            onClose={() => setShowFromAccountPicker(false)}
            accounts={accounts}
            selectedAccountId={fromAccount?.id}
            onSelect={setFromAccount}
            title="Select From Account"
            excludeAccountId={toAccount?.id}
            typeColor={typeColor}
          />
        )}

        {setToAccount && (
          <AccountPickerSheet
            visible={showToAccountPicker}
            onClose={() => setShowToAccountPicker(false)}
            accounts={accounts}
            selectedAccountId={toAccount?.id}
            onSelect={setToAccount}
            title="Select To Account"
            excludeAccountId={fromAccount?.id}
            typeColor={typeColor}
          />
        )}

        {/* Category Picker (Expense) */}
        {setCategory && setSubcategory && (
          <CategoryPicker
            visible={showCategoryPicker}
            onClose={() => setShowCategoryPicker(false)}
            onSelect={(cat, sub) => {
              if (onCategorySelected) {
                onCategorySelected(cat, sub);
              } else {
                setCategory(cat);
                setSubcategory(sub);
              }
              setShowCategoryPicker(false);
            }}
            type="expense"
          />
        )}

        {/* Note Sheet */}
        <NoteSheet
          visible={showNoteSheet}
          onClose={() => setShowNoteSheet(false)}
          value={description}
          onSave={setDescription}
          typeColor={typeColor}
        />

        {/* Income Source Sheet */}
        {setSubcategory && (
          <IncomeSourceSheet
            visible={showIncomeSourceSheet}
            onClose={() => setShowIncomeSourceSheet(false)}
            sources={incomeSources}
            selectedSource={subcategory}
            selectedSubcategory={incomeSubcategory}
            onSelect={(srcName, subName) => {
              setSubcategory(srcName);
              if (setIncomeSubcategory) setIncomeSubcategory(subName);
              setShowIncomeSourceSheet(false);
            }}
            typeColor={typeColor}
          />
        )}

        {/* Smart Suggestions Sheet */}
        <SmartSuggestionsSheet
          visible={showSmartSuggestions}
          onClose={() => setShowSmartSuggestions(false)}
          typeColor={typeColor}
          onApplyAmount={(amt) => setDisplay(amt)}
          onApplySuggestion={(sug) => {
            setDisplay(sug.amount.toString());
            if (sug.category && setCategory) setCategory(sug.category);
            if (sug.subcategory && setSubcategory) setSubcategory(sug.subcategory);
            if (sug.accountId && accounts.length > 0) {
              const matchedAcc = accounts.find((a) => a.id === sug.accountId);
              if (matchedAcc && setSelectedAccount) setSelectedAccount(matchedAcc);
            }
            if (sug.description) setDescription(sug.description);
          }}
        />

        {/* Success Overlay */}
        <SuccessAnimation
          visible={showSuccess}
          onAnimationFinish={onSuccessFinish || (() => {})}
          message={successMessage}
        />

        {/* Duplicate Warning Sheet */}
        {showDuplicateWarning && onDuplicateCancel && onDuplicateSaveAnyway && (
          <ConfirmActionSheet
            visible={showDuplicateWarning}
            title="Duplicate Transaction?"
            description={`A transaction of ₹${display} was recently added. Save anyway?`}
            confirmLabel="Save Anyway"
            actionType="warning"
            onConfirm={onDuplicateSaveAnyway}
            onCancel={onDuplicateCancel}
          />
        )}

        {/* Unsaved Changes Discard Confirmation Sheet (App Standard Component) */}
        <ConfirmSheet
          visible={showDiscardSheet}
          title="Discard Changes?"
          message="You have unsaved details entered. Are you sure you want to discard them?"
          confirmLabel="Discard"
          cancelLabel="Keep Editing"
          destructive={true}
          onConfirm={() => {
            setShowDiscardSheet(false);
            onClose();
          }}
          onCancel={() => setShowDiscardSheet(false)}
        />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: Colors.white,
    ...Layout.shadows.sm,
  },
  headerTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  sparkleBtn: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: Colors.white,
    ...Layout.shadows.sm,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 16,
  },
  smartSuggestionsContainer: {
    paddingHorizontal: 20,
    marginTop: 6,
    marginBottom: 4,
  },
  smartSuggestionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 6,
  },
  smartSuggestionsLabel: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
  },
  smartSuggestionsScroll: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 10,
  },
  smartSuggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.gray[200],
    ...Layout.shadows.sm,
    gap: 4,
  },
  smartSuggestionChipText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
    color: Colors.gray[800],
  },
  smartSuggestionChipAccount: {
    fontSize: 10,
    fontFamily: Typography.family.regular,
    color: Colors.gray[500],
  },
  recurringContainer: {
    marginHorizontal: 16,
    marginVertical: 8,
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.gray[200],
    ...Layout.shadows.sm,
  },
  recurringCheckboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.8,
    borderColor: Colors.gray[400],
    backgroundColor: Colors.white,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recurringTitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  recurringSubtitle: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: Colors.gray[500],
    marginTop: 1,
  },
  recurrencePeriodSection: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.gray[100],
  },
  recurrencePeriodLabel: {
    fontSize: 10,
    fontFamily: Typography.family.bold,
    color: Colors.gray[400],
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  recurrencePillRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  recurrencePill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: Colors.gray[100],
    borderWidth: 1,
    borderColor: Colors.gray[200],
    alignItems: 'center',
    justifyContent: 'center',
  },
  recurrencePillText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: Colors.gray[700],
  },
  customRecurrenceBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: Colors.gray[50],
    borderWidth: 1,
    borderColor: Colors.gray[200],
  },
  customRecurrenceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  customRecurrenceLabel: {
    fontSize: 10,
    fontFamily: Typography.family.bold,
    color: Colors.gray[500],
    letterSpacing: 0.6,
  },
  customInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customNumberInput: {
    width: 60,
    height: 38,
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderRadius: 10,
    textAlign: 'center',
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
    paddingHorizontal: 4,
  },
  customUnitPills: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  customUnitPill: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray[200],
    alignItems: 'center',
    justifyContent: 'center',
  },
  customUnitPillText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: Colors.gray[600],
  },
  quickPresetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.gray[200],
  },
  quickPresetChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray[200],
  },
  quickPresetText: {
    fontSize: 10,
    fontFamily: Typography.family.medium,
    color: Colors.gray[600],
  },
  recurrencePreviewBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: Colors.gray[100],
  },
  recurrencePreviewText: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
    flex: 1,
  },
});
