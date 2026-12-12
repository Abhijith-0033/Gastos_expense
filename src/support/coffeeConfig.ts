export const COFFEE_CONFIG = {
  ENABLED: true,
  PAGE_URL: 'https://buymeacoffee.com/gastossuppz',
  UPI_ID: '',
  UPI_NAME: 'Gastos',
  IDLE_COLLAPSE_MS: 4000,
  BUTTON_SIZE: 48,
  TAP_MOVE_THRESHOLD: 15,
} as const;

export const COFFEE_STORAGE_KEYS = {
  FLOATING_ENABLED: 'coffee_floating_enabled',
  POSITION: 'coffee_button_position',
} as const;

// Routes where the floating button must be hidden
// Matches expo-router usePathname() output exactly
export const COFFEE_HIDDEN_ROUTES: string[] = [
  '/(tabs)/add',
  '/add-income',
  '/add-transfer',
  '/edit-transaction',
  '/quick-guide',        // Onboarding Tour screen
  '/user-name',
  '/certificate',
  '/security/app-lock-settings',
  '/security/setup-pin',
  '/security/lock-screen',
  '/support/coffee',     // The support screen itself
  '/coffee',
];
