import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, CheckCircle2 } from 'lucide-react-native';
import { Colors, Typography, Layout } from '../../constants/Theme';
import { ERROR_MESSAGES } from '../../constants/errorMessages';
import { COFFEE_CONFIG } from './coffeeConfig';
import { useCoffeeSettings } from './useCoffeeSettings';
import { openCoffeePage, openUpi } from './openExternal';
import { BuyMeACoffeeIcon } from './BuyMeACoffeeIcon';
import { Snackbar } from '../../components/Snackbar';

export default function CoffeeSupportScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { floatingEnabled, setFloatingEnabled } = useCoffeeSettings();

  const [loadingCoffee, setLoadingCoffee] = useState(false);
  const [loadingUpi, setLoadingUpi] = useState(false);
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');

  const handleBuyCoffee = async () => {
    if (loadingCoffee) return;
    try {
      setLoadingCoffee(true);
      const res = await openCoffeePage();
      if (!res.success) {
        setSnackbarMessage(ERROR_MESSAGES.COFFEE_OPEN_FAILED);
        setSnackbarVisible(true);
      }
    } catch {
      setSnackbarMessage(ERROR_MESSAGES.COFFEE_OPEN_FAILED);
      setSnackbarVisible(true);
    } finally {
      setLoadingCoffee(false);
    }
  };

  const handleUpiPay = async () => {
    if (loadingUpi) return;
    try {
      setLoadingUpi(true);
      const res = await openUpi();
      if (res.copied) {
        setSnackbarMessage(ERROR_MESSAGES.UPI_COPIED);
        setSnackbarVisible(true);
      } else if (!res.success) {
        setSnackbarMessage(ERROR_MESSAGES.COFFEE_OPEN_FAILED);
        setSnackbarVisible(true);
      }
    } catch {
      setSnackbarMessage(ERROR_MESSAGES.COFFEE_OPEN_FAILED);
      setSnackbarVisible(true);
    } finally {
      setLoadingUpi(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Top Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressedBtn]}
          accessibilityLabel="Back"
          accessibilityRole="button"
          hitSlop={8}
        >
          <ArrowLeft size={24} color={Colors.gray[900]} />
        </Pressable>
        <Text style={styles.headerTitle}>Buy Me a Coffee</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + Layout.spacing.xxl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroIconBox}>
            <BuyMeACoffeeIcon size={44} color={Colors.gray[900]} />
          </View>
          <Text style={styles.heroTitle}>Support Gastos</Text>
          <Text style={styles.heroSubtitle}>
            Gastos is 100% free and open-source. If it has saved you time or money,
            consider buying a coffee to support continued development.
          </Text>
        </View>

        {/* What your support pays for */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>What your support pays for</Text>

          <View style={styles.bulletRow}>
            <View style={styles.bulletIconBox}>
              <CheckCircle2 size={16} color={Colors.success[600]} />
            </View>
            <View style={styles.bulletTextBox}>
              <Text style={styles.bulletTitle}>Bug fixes & daily maintenance</Text>
              <Text style={styles.bulletSubtitle}>
                Keeping everything fast, reliable, and smooth
              </Text>
            </View>
          </View>

          <View style={styles.bulletRow}>
            <View style={styles.bulletIconBox}>
              <CheckCircle2 size={16} color={Colors.success[600]} />
            </View>
            <View style={styles.bulletTextBox}>
              <Text style={styles.bulletTitle}>New features & improvements</Text>
              <Text style={styles.bulletSubtitle}>
                Continuous enhancements, insights, and tools
              </Text>
            </View>
          </View>

          <View style={[styles.bulletRow, styles.bulletRowLast]}>
            <View style={styles.bulletIconBox}>
              <CheckCircle2 size={16} color={Colors.success[600]} />
            </View>
            <View style={styles.bulletTextBox}>
              <Text style={styles.bulletTitle}>Server, backups & infrastructure</Text>
              <Text style={styles.bulletSubtitle}>
                Covering hosting, build systems, and development costs
              </Text>
            </View>
          </View>
        </View>

        {/* Primary CTA: Buy Me a Coffee */}
        <Pressable
          style={({ pressed }) => [styles.primaryBtn, pressed && styles.primaryBtnPressed]}
          onPress={handleBuyCoffee}
          accessibilityLabel="Buy me a coffee"
          accessibilityRole="button"
        >
          <View style={styles.btnIcon}>
            <BuyMeACoffeeIcon size={22} color={Colors.gray[900]} />
          </View>
          <Text style={styles.primaryBtnText}>
            {loadingCoffee ? 'Opening...' : 'Buy me a coffee'}
          </Text>
        </Pressable>

        {/* Optional UPI Button */}
        {Boolean(COFFEE_CONFIG.UPI_ID) && (
          <Pressable
            style={({ pressed }) => [styles.upiBtn, pressed && styles.upiBtnPressed]}
            onPress={handleUpiPay}
            accessibilityLabel="Pay via UPI"
            accessibilityRole="button"
          >
            <Text style={styles.upiBtnText}>
              {loadingUpi ? 'Opening UPI...' : 'Pay via UPI'}
            </Text>
          </Pressable>
        )}

        {/* Disclaimer / Free Guarantee */}
        <Text style={styles.disclaimerText}>
          Supporting is optional and never unlocks anything — all features are free for everyone.
        </Text>

        {/* Floating Button Toggle Section */}
        <View style={styles.settingsSection}>
          <Text style={styles.sectionTitle}>PREFERENCES</Text>
          <View style={styles.settingCard}>
            <View style={styles.settingRow}>
              <View style={styles.settingIconBox}>
                <BuyMeACoffeeIcon size={20} color={Colors.gray[900]} />
              </View>
              <View style={styles.settingTextBox}>
                <Text style={styles.settingTitle}>Floating coffee button</Text>
                <Text style={styles.settingSubtitle}>Quick access on every screen</Text>
              </View>
              <Switch
                value={floatingEnabled}
                onValueChange={setFloatingEnabled}
                trackColor={{ true: Colors.coffee, false: Colors.gray[200] }}
                thumbColor={Colors.white}
              />
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Snackbar */}
      <Snackbar
        visible={snackbarVisible}
        message={snackbarMessage}
        onDismiss={() => setSnackbarVisible(false)}
        bottomOffset={insets.bottom + 16}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.gray[50],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Layout.spacing.lg,
    paddingVertical: Layout.spacing.md,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray[100],
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: Layout.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedBtn: {
    opacity: 0.6,
  },
  headerTitle: {
    fontSize: Typography.size.lg,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  headerSpacer: {
    width: 40,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Layout.spacing.lg,
    paddingTop: Layout.spacing.lg,
  },
  heroCard: {
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.xl,
    padding: Layout.spacing.xl,
    alignItems: 'center',
    marginBottom: Layout.spacing.lg,
    ...Layout.shadows.sm,
  },
  heroIconBox: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.coffee,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Layout.spacing.md,
    ...Layout.shadows.md,
  },
  heroTitle: {
    fontSize: Typography.size.xxl,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
    marginBottom: Layout.spacing.sm,
    textAlign: 'center',
  },
  heroSubtitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.regular,
    color: Colors.gray[500],
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: Layout.spacing.xs,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.lg,
    marginBottom: Layout.spacing.xl,
    ...Layout.shadows.sm,
  },
  cardTitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Layout.spacing.md,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: Layout.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray[100],
  },
  bulletRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 0,
  },
  bulletIconBox: {
    marginTop: 2,
    marginRight: Layout.spacing.md,
  },
  bulletTextBox: {
    flex: 1,
  },
  bulletTitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    color: Colors.gray[800],
    marginBottom: 2,
  },
  bulletSubtitle: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.regular,
    color: Colors.gray[500],
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    backgroundColor: Colors.coffee,
    borderRadius: Layout.radius.lg,
    marginBottom: Layout.spacing.md,
    ...Layout.shadows.md,
  },
  primaryBtnPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  btnIcon: {
    marginRight: Layout.spacing.sm,
  },
  primaryBtnText: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  upiBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.lg,
    borderWidth: 1.5,
    borderColor: Colors.primary[600],
    marginBottom: Layout.spacing.md,
  },
  upiBtnPressed: {
    backgroundColor: Colors.primary[50],
    transform: [{ scale: 0.98 }],
  },
  upiBtnText: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: Colors.primary[600],
  },
  disclaimerText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.regular,
    fontStyle: 'italic',
    color: Colors.gray[400],
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: Layout.spacing.xl,
    paddingHorizontal: Layout.spacing.lg,
  },
  settingsSection: {
    marginTop: Layout.spacing.sm,
  },
  sectionTitle: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: Colors.gray[500],
    letterSpacing: 1,
    marginBottom: Layout.spacing.sm,
    paddingHorizontal: Layout.spacing.xs,
  },
  settingCard: {
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.lg,
    paddingHorizontal: Layout.spacing.lg,
    ...Layout.shadows.sm,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Layout.spacing.md,
  },
  settingIconBox: {
    width: 36,
    height: 36,
    borderRadius: Layout.radius.md,
    backgroundColor: 'rgba(255,221,0,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Layout.spacing.md,
  },
  settingTextBox: {
    flex: 1,
  },
  settingTitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    color: Colors.gray[900],
  },
  settingSubtitle: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.regular,
    color: Colors.gray[500],
    marginTop: 2,
  },
});
