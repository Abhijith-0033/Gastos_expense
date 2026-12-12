import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Modal,
  Animated,
  Dimensions,
  TouchableWithoutFeedback,
} from 'react-native';
import { Colors, Typography, Layout } from '../../constants/Theme';
import { ERROR_MESSAGES } from '../../constants/errorMessages';
import { openCoffeePage } from './openExternal';
import { BuyMeACoffeeIcon } from './BuyMeACoffeeIcon';
import { Snackbar } from '../../components/Snackbar';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface CoffeeQuickSheetProps {
  visible: boolean;
  onClose: () => void;
  onHideButton: () => void;
}

export const CoffeeQuickSheet: React.FC<CoffeeQuickSheetProps> = ({
  visible,
  onClose,
  onHideButton,
}) => {
  const slideAnim = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (visible) {
      Animated.spring(slideAnim, {
        toValue: 0,
        damping: 20,
        stiffness: 200,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(slideAnim, {
        toValue: SCREEN_HEIGHT,
        duration: 250,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, slideAnim]);

  if (!visible) return null;

  const handleBuyCoffee = async () => {
    if (loading) return;
    try {
      setLoading(true);
      const res = await openCoffeePage();
      if (!res.success) {
        setSnackbarMessage(ERROR_MESSAGES.COFFEE_OPEN_FAILED);
        setSnackbarVisible(true);
      } else {
        onClose();
      }
    } catch {
      setSnackbarMessage(ERROR_MESSAGES.COFFEE_OPEN_FAILED);
      setSnackbarVisible(true);
    } finally {
      setLoading(false);
    }
  };

  const handleHide = () => {
    onHideButton();
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop} />
      </TouchableWithoutFeedback>

      <Animated.View style={[styles.sheet, { transform: [{ translateY: slideAnim }] }]}>
        {/* Drag Handle */}
        <View style={styles.handle} />

        {/* Coffee Icon Badge */}
        <View style={styles.iconCircle}>
          <BuyMeACoffeeIcon size={34} color={Colors.gray[900]} />
        </View>

        {/* Title */}
        <Text style={styles.title}>Enjoying Gastos?</Text>

        {/* Description */}
        <Text style={styles.description}>
          Gastos is 100% free and open-source. If it has saved you time or money,
          consider buying a coffee to support continued development.
        </Text>

        {/* Primary Action Button: Buy me a coffee */}
        <Pressable
          style={({ pressed }) => [styles.primaryBtn, pressed && styles.primaryBtnPressed]}
          onPress={handleBuyCoffee}
          accessibilityLabel="Buy me a coffee"
          accessibilityRole="button"
        >
          <View style={styles.btnIcon}>
            <BuyMeACoffeeIcon size={20} color={Colors.gray[900]} />
          </View>
          <Text style={styles.primaryBtnText}>
            {loading ? 'Opening...' : 'Buy me a coffee'}
          </Text>
        </Pressable>

        {/* Secondary Action Button: Maybe later */}
        <Pressable
          style={({ pressed }) => [styles.secondaryBtn, pressed && styles.secondaryBtnPressed]}
          onPress={onClose}
          accessibilityLabel="Maybe later"
          accessibilityRole="button"
        >
          <Text style={styles.secondaryBtnText}>Maybe later</Text>
        </Pressable>

        {/* Hide Button Link */}
        <Pressable
          style={({ pressed }) => [styles.hideLink, pressed && styles.hideLinkPressed]}
          onPress={handleHide}
          accessibilityLabel="Hide this button"
          accessibilityRole="button"
          hitSlop={8}
        >
          <Text style={styles.hideLinkText}>Hide this button</Text>
        </Pressable>

        {/* Local Snackbar for connection / opening error feedback */}
        <Snackbar
          visible={snackbarVisible}
          message={snackbarMessage}
          onDismiss={() => setSnackbarVisible(false)}
          bottomOffset={20}
        />
      </Animated.View>
    </Modal>
  );
};

export default CoffeeQuickSheet;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.white,
    borderTopLeftRadius: Layout.radius.xl,
    borderTopRightRadius: Layout.radius.xl,
    paddingHorizontal: Layout.spacing.xl,
    paddingTop: Layout.spacing.md,
    paddingBottom: Layout.spacing.xxl,
    alignItems: 'center',
    ...Layout.shadows.lg,
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: Colors.gray[200],
    borderRadius: 2,
    marginBottom: Layout.spacing.lg,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.coffee,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Layout.spacing.md,
    ...Layout.shadows.sm,
  },
  title: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
    textAlign: 'center',
    marginBottom: Layout.spacing.sm,
  },
  description: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.regular,
    color: Colors.gray[500],
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Layout.spacing.xl,
    paddingHorizontal: Layout.spacing.sm,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: 48,
    borderRadius: Layout.radius.md,
    backgroundColor: Colors.coffee,
    marginBottom: Layout.spacing.sm,
    ...Layout.shadows.sm,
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
  secondaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: 44,
    borderRadius: Layout.radius.md,
    backgroundColor: Colors.gray[100],
    marginBottom: Layout.spacing.md,
  },
  secondaryBtnPressed: {
    backgroundColor: Colors.gray[200],
    transform: [{ scale: 0.98 }],
  },
  secondaryBtnText: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    color: Colors.gray[700],
  },
  hideLink: {
    paddingVertical: Layout.spacing.xs,
    paddingHorizontal: Layout.spacing.sm,
  },
  hideLinkPressed: {
    opacity: 0.6,
  },
  hideLinkText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: Colors.gray[400],
    textDecorationLine: 'underline',
  },
});
