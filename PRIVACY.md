# Privacy Policy — Gastos

Gastos is built to be **offline-first** and **privacy-respecting**.

## 1. Where your data lives
- All your transactions, accounts, categories, budgets, expense books, bill-splitter groups, EMIs, debts, chit funds, and reminders are stored **locally on your device** in an SQLite database.
- Gastos does **not** require an account, login, or cloud sync to work.

## 2. Analytics & tracking
- Gastos contains **no third-party ad networks** and **no behavioral tracking SDKs**.
- Your financial records are never sold, shared, or uploaded by the app.

## 3. On-device security
- Optional **PIN and biometric lock** (`expo-local-authentication`) and sensitive local settings (`expo-secure-store`) stay strictly on your device.

## 4. Permissions
Gastos requests only the permissions needed for its features (such as biometric lock, local notifications, and media/file access for exporting PDF reports or restoring JSON backups). Unrelated permissions such as microphone recording (`RECORD_AUDIO`), system overlays (`SYSTEM_ALERT_WINDOW`), and audio/video media library access are explicitly blocked in `app.json`.

## 5. Optional integrations
- **Buy Me a Coffee:** Tapping the support link opens `https://buymeacoffee.com/gastossuppz` in your browser.
- **Telegram Bot (Optional):** Only used if you explicitly configure and connect your own self-hosted `telegram-server/` bot in Settings.

## 6. Backups
You can export a full JSON backup of your data at any time and store it wherever you choose.
