import AsyncStorage from '@react-native-async-storage/async-storage';
import { COFFEE_STORAGE_KEYS } from './coffeeConfig';

export type CoffeeButtonPosition = {
  side: 'left' | 'right';
  yRatio: number; // 0–1
};

const DEFAULT_POSITION: CoffeeButtonPosition = { side: 'right', yRatio: 0.6 };

export async function loadFloatingEnabled(): Promise<boolean> {
  try {
    const val = await AsyncStorage.getItem(COFFEE_STORAGE_KEYS.FLOATING_ENABLED);
    if (val === null) return true; // default true
    return val === 'true';
  } catch {
    return true;
  }
}

export async function saveFloatingEnabled(enabled: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(COFFEE_STORAGE_KEYS.FLOATING_ENABLED, enabled ? 'true' : 'false');
  } catch {
    // silently fail
  }
}

export async function loadButtonPosition(): Promise<CoffeeButtonPosition> {
  try {
    const raw = await AsyncStorage.getItem(COFFEE_STORAGE_KEYS.POSITION);
    if (!raw) return DEFAULT_POSITION;
    const parsed = JSON.parse(raw);
    if (
      (parsed.side === 'left' || parsed.side === 'right') &&
      typeof parsed.yRatio === 'number' &&
      parsed.yRatio >= 0 && parsed.yRatio <= 1
    ) {
      return parsed as CoffeeButtonPosition;
    }
    return DEFAULT_POSITION;
  } catch {
    return DEFAULT_POSITION;
  }
}

export async function saveButtonPosition(pos: CoffeeButtonPosition): Promise<void> {
  try {
    await AsyncStorage.setItem(COFFEE_STORAGE_KEYS.POSITION, JSON.stringify(pos));
  } catch {
    // silently fail
  }
}
