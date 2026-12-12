import { useState, useEffect, useCallback, useRef } from 'react';
import {
  loadFloatingEnabled,
  saveFloatingEnabled,
  loadButtonPosition,
  saveButtonPosition,
  CoffeeButtonPosition,
} from './coffeeStorage';

export interface CoffeeSettings {
  loaded: boolean;
  floatingEnabled: boolean;
  setFloatingEnabled: (enabled: boolean) => Promise<void>;
  position: CoffeeButtonPosition;
  setPosition: (pos: CoffeeButtonPosition) => Promise<void>;
}

export function useCoffeeSettings(): CoffeeSettings {
  const [loaded, setLoaded] = useState(false);
  const [floatingEnabled, setFloatingEnabledState] = useState(true);
  const [position, setPositionState] = useState<CoffeeButtonPosition>({ side: 'right', yRatio: 0.6 });
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    const load = async () => {
      const [enabled, pos] = await Promise.all([
        loadFloatingEnabled(),
        loadButtonPosition(),
      ]);
      if (!cancelled) {
        setFloatingEnabledState(enabled);
        setPositionState(pos);
        setLoaded(true);
      }
    };

    load();

    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, []);

  const setFloatingEnabled = useCallback(async (enabled: boolean) => {
    setFloatingEnabledState(enabled);
    await saveFloatingEnabled(enabled);
  }, []);

  const setPosition = useCallback(async (pos: CoffeeButtonPosition) => {
    setPositionState(pos);
    await saveButtonPosition(pos);
  }, []);

  return { loaded, floatingEnabled, setFloatingEnabled, position, setPosition };
}
