import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Pressable,
  StyleSheet,
  Dimensions,
  Keyboard,
  PanResponder,
  Animated,
  ScaledSize,
} from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Colors, Layout } from '../../constants/Theme';
import { COFFEE_CONFIG, COFFEE_HIDDEN_ROUTES } from './coffeeConfig';
import { useCoffeeSettings } from './useCoffeeSettings';
import { CoffeeButtonPosition } from './coffeeStorage';
import { BuyMeACoffeeIcon } from './BuyMeACoffeeIcon';
import { openCoffeePage } from './openExternal';
import { CoffeeQuickSheet } from './CoffeeQuickSheet';
import { Snackbar } from '../../components/Snackbar';

const BUTTON_SIZE = COFFEE_CONFIG.BUTTON_SIZE; // 48
const TAB_BAR_CLEARANCE = 120; // Safe clearance above tab bar and center FAB
const SAFE_TOP = 80; // Safe clearance below status bar and header

function getInitialPosition(
  pos: CoffeeButtonPosition,
  dims: { width: number; height: number }
): { x: number; y: number } {
  const x = pos.side === 'right' ? dims.width - BUTTON_SIZE - 16 : 16;
  const rawY = pos.yRatio * dims.height;
  const clampedY = Math.max(
    SAFE_TOP,
    Math.min(rawY, dims.height - TAB_BAR_CLEARANCE - BUTTON_SIZE)
  );
  return { x, y: clampedY };
}

interface FloatingCoffeeButtonProps {
  forceHide?: boolean;
}

export const FloatingCoffeeButton: React.FC<FloatingCoffeeButtonProps> = ({
  forceHide = false,
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const { loaded, floatingEnabled, setFloatingEnabled, position, setPosition } =
    useCoffeeSettings();

  const [sheetVisible, setSheetVisible] = useState(false);
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [dims, setDims] = useState(() => Dimensions.get('window'));

  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const collapseOffset = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(1)).current;

  const isDragging = useRef(false);
  const dragStartPos = useRef({ x: 0, y: 0 });
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentSideRef = useRef<'left' | 'right'>(position.side);
  const dimsRef = useRef(dims);
  const positionRef = useRef(position);

  dimsRef.current = dims;
  positionRef.current = position;

  // Handle screen dimension changes
  useEffect(() => {
    const subscription = Dimensions.addEventListener(
      'change',
      ({ window }: { window: ScaledSize }) => {
        setDims(window);
        const { x, y } = getInitialPosition(positionRef.current, window);
        pan.setValue({ x, y });
      }
    );
    return () => subscription?.remove();
  }, [pan]);

  // Handle keyboard show / hide
  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () =>
      setKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener('keyboardDidHide', () =>
      setKeyboardVisible(false)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Idle timer controls
  const startIdleTimer = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => {
      const targetOffset =
        currentSideRef.current === 'right'
          ? BUTTON_SIZE / 2
          : -BUTTON_SIZE / 2;

      Animated.parallel([
        Animated.timing(collapseOffset, {
          toValue: targetOffset,
          duration: 300,
          useNativeDriver: false,
        }),
        Animated.timing(opacityAnim, {
          toValue: 0.6,
          duration: 300,
          useNativeDriver: false,
        }),
      ]).start();
    }, COFFEE_CONFIG.IDLE_COLLAPSE_MS);
  }, [collapseOffset, opacityAnim]);

  const resetIdleTimer = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    collapseOffset.setValue(0);
    opacityAnim.setValue(1);
    startIdleTimer();
  }, [collapseOffset, opacityAnim, startIdleTimer]);

  // Direct navigation handler on click / tap
  const handlePress = useCallback(() => {
    resetIdleTimer();
    try {
      router.push('/support/coffee' as any);
    } catch {
      try {
        router.push('/coffee' as any);
      } catch {
        openCoffeePage();
      }
    }
  }, [resetIdleTimer, router]);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
    };
  }, []);

  // Initial positioning when settings are loaded from storage
  useEffect(() => {
    if (loaded) {
      currentSideRef.current = position.side;
      const { x, y } = getInitialPosition(position, dimsRef.current);
      pan.setValue({ x, y });
      startIdleTimer();
    }
  }, [loaded, position, pan, startIdleTimer]);

  // PanResponder tuned for smooth drag without intercepting taps
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: (_, gs) => {
          return (
            Math.abs(gs.dx) > COFFEE_CONFIG.TAP_MOVE_THRESHOLD ||
            Math.abs(gs.dy) > COFFEE_CONFIG.TAP_MOVE_THRESHOLD
          );
        },
        onMoveShouldSetPanResponderCapture: (_, gs) => {
          return (
            Math.abs(gs.dx) > COFFEE_CONFIG.TAP_MOVE_THRESHOLD ||
            Math.abs(gs.dy) > COFFEE_CONFIG.TAP_MOVE_THRESHOLD
          );
        },
        onPanResponderGrant: (evt) => {
          resetIdleTimer();
          // @ts-ignore
          pan.setOffset({
            x: (pan.x as any)._value,
            y: (pan.y as any)._value,
          });
          pan.setValue({ x: 0, y: 0 });
          isDragging.current = true;
          dragStartPos.current = {
            x: evt.nativeEvent.pageX,
            y: evt.nativeEvent.pageY,
          };
        },
        onPanResponderMove: (evt, gs) => {
          pan.x.setValue(gs.dx);
          pan.y.setValue(gs.dy);
        },
        onPanResponderRelease: () => {
          pan.flattenOffset();

          if (!isDragging.current) {
            handlePress();
            return;
          }

          // Drag gesture: snap to left/right edge and clamp Y
          const currentX = (pan.x as any)._value;
          const currentY = (pan.y as any)._value;
          const midX = dimsRef.current.width / 2;
          const snapSide: 'left' | 'right' =
            currentX + BUTTON_SIZE / 2 > midX ? 'right' : 'left';
          const snapX =
            snapSide === 'right'
              ? dimsRef.current.width - BUTTON_SIZE - 16
              : 16;
          const clampedY = Math.max(
            SAFE_TOP,
            Math.min(
              currentY,
              dimsRef.current.height - TAB_BAR_CLEARANCE - BUTTON_SIZE
            )
          );
          const yRatio = clampedY / dimsRef.current.height;

          currentSideRef.current = snapSide;

          Animated.spring(pan, {
            toValue: { x: snapX, y: clampedY },
            damping: 20,
            stiffness: 200,
            useNativeDriver: false,
          }).start(() => {
            isDragging.current = false;
            startIdleTimer();
          });

          setPosition({ side: snapSide, yRatio });
        },
        onPanResponderTerminate: () => {
          pan.flattenOffset();
          isDragging.current = false;
          startIdleTimer();
        },
      }),
    [handlePress, pan, resetIdleTimer, setPosition, startIdleTimer]
  );

  // Hidden route matching
  const isHiddenRoute = useMemo(() => {
    if (!pathname) return false;
    return COFFEE_HIDDEN_ROUTES.some((route) => {
      if (route === pathname) return true;
      if (pathname.startsWith(route)) return true;
      return false;
    });
  }, [pathname]);

  const isButtonVisible =
    COFFEE_CONFIG.ENABLED &&
    loaded &&
    floatingEnabled &&
    !keyboardVisible &&
    !forceHide &&
    !isHiddenRoute;

  // Don't render anything if everything is inactive
  if (!isButtonVisible && !snackbarVisible && !sheetVisible) {
    return null;
  }

  const handleHideButton = async () => {
    setSheetVisible(false);
    setSnackbarMessage('You can turn it back on in Settings > Support.');
    setSnackbarVisible(true);
    await setFloatingEnabled(false);
  };

  return (
    <View style={styles.container} pointerEvents="box-none">
      {isButtonVisible && (
        <Animated.View
          style={[
            styles.button,
            {
              opacity: opacityAnim,
              transform: [
                { translateX: Animated.add(pan.x, collapseOffset) },
                { translateY: pan.y },
              ],
            },
          ]}
          {...panResponder.panHandlers}
        >
          <Pressable
            style={({ pressed }) => [
              styles.inner,
              pressed && styles.innerPressed,
            ]}
            accessibilityLabel="Buy me a coffee"
            accessibilityRole="button"
            hitSlop={12}
            onPress={handlePress}
          >
            <BuyMeACoffeeIcon size={24} color={Colors.gray[900]} />
          </Pressable>
        </Animated.View>
      )}

      {/* Quick Sheet Modal */}
      <CoffeeQuickSheet
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
        onHideButton={handleHideButton}
      />

      {/* Screen-level Snackbar for floating button feedback */}
      <Snackbar
        visible={snackbarVisible}
        message={snackbarMessage}
        onDismiss={() => setSnackbarVisible(false)}
        bottomOffset={100}
      />
    </View>
  );
};

export default FloatingCoffeeButton;

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 999,
    elevation: 999,
  },
  button: {
    position: 'absolute',
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    backgroundColor: Colors.coffee,
    ...Layout.shadows.md,
    elevation: 1000,
    zIndex: 1000,
  },
  inner: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: BUTTON_SIZE / 2,
  },
  innerPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.92 }],
  },
});
