<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/readme/logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="assets/readme/logo-light.svg" />
    <img src="assets/readme/logo-light.svg" alt="Gastos — Personal Finance & Expense Tracker" width="380" />
  </picture>
</p>

<p align="center">
  <strong>One calm, offline-first app to track, plan, split and understand every rupee you spend.</strong><br />
  Expenses · Budgets · Analytics · Expense Books · Bill Splitter · EMIs & Debts · Reminders
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-4.1.0-EA1F59?style=flat-square" alt="Version 4.1.0" />
  <img src="https://img.shields.io/badge/build-50-333333?style=flat-square" alt="Build 50" />
  <img src="https://img.shields.io/badge/Expo-SDK%2054-000020?style=flat-square&logo=expo&logoColor=white" alt="Expo SDK 54" />
  <img src="https://img.shields.io/badge/React%20Native-0.81-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React Native 0.81" />
  <img src="https://img.shields.io/badge/Android-edge--to--edge-34C759?style=flat-square&logo=android&logoColor=white" alt="Android" />
  <img src="https://img.shields.io/badge/storage-SQLite%20local--first-333333?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite local-first" />
</p>

<p align="center">
  <a href="#at-a-glance">At a glance</a> ·
  <a href="#what-gastos-does">Features</a> ·
  <a href="#screens">Screens</a> ·
  <a href="#build-from-source">Build from source</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#data-safety--privacy">Privacy</a> ·
  <a href="#support">Support</a>
</p>

Gastos is a personal finance application built with Expo and React Native. Track daily expenses, income and transfers across multiple accounts, manage budgets and savings goals, split bills with friends, monitor EMIs, debts and chit funds, and export clean PDF reports — all stored locally on your device in SQLite with no mandatory account required.

Built with a product-first mindset, Gastos focuses on **financial correctness**, **atomic balance updates**, **clear visual insights**, and **everyday speed**.

> **Current release:** `v4.1.0` (Android `versionCode 50`). Supports Android & iOS via Expo, with biometric/PIN app lock, scheduled reminders, JSON backup & restore, and optional Telegram bot integration.

<p align="center"><img src="assets/readme/divider.svg" alt="" width="880" /></p>

## At a glance

<table>
  <tr>
    <td width="33%" valign="top"><b>Track</b><br />Expenses, income and account transfers across multiple wallets with instant balance recalculation.</td>
    <td width="33%" valign="top"><b>Plan</b><br />Monthly budgets, savings goals, sinking funds, tax deductions and a forward-looking cash flow calendar.</td>
    <td width="33%" valign="top"><b>Split</b><br />Group bill splitter with equal or custom splits, live who-owes-whom balances and settlement tracking.</td>
  </tr>
  <tr>
    <td width="33%" valign="top"><b>Analyze</b><br />Interactive bar, line and pie charts, spending heatmap calendar, breakdowns and PDF report exports.</td>
    <td width="33%" valign="top"><b>Stay ahead</b><br />Track EMIs, debts, chit funds, recurring bills and 28/56/84-day mobile recharge expiries with local alerts.</td>
    <td width="33%" valign="top"><b>Protect</b><br />Offline-first SQLite database, biometric/PIN lock, atomic transactions and full JSON backup & restore.</td>
  </tr>
</table>

<p align="center"><img src="assets/readme/divider.svg" alt="" width="880" /></p>

## What Gastos does

### Everyday money tracking

- Add, edit and delete **expenses**, **income** and **account transfers** with dedicated detail views.
- Manage **multiple accounts** with real-time, recalculated balances.
- Organize transactions with custom **categories**, **subcategories** and **income sources**.
- Subtle feedback that feels good to use: separate sounds for expense & income, haptics, Lottie animations and edge-to-edge SafeArea layouts.

### Budgets, goals & financial planning

- Set **budgets** and keep an eye on spending against limits before the month runs out.
- Track **savings goals** and **sinking funds** with contribution history and progress views.
- Plan ahead with the **Cash Flow** view, **Future Calendar**, **Debt Calculator** and **Tax Planner** (with deduction tracking).

### EMIs, debts, chit funds & reminders

- Dedicated **EMI Tracker** and **Debt Tracker** with account-linked repayments and detail timelines.
- Manage **Chit Funds** with monthly records and edit views.
- Schedule **recurring expenses** and **upcoming bills** so nothing catches you off guard.
- Smart **mobile recharge validity tracking** (28 / 56 / 84 days) with automatic expiry calculation and local reminder notifications.
- Configurable **daily 9 PM expense reminders** and notification controls.

### Expense books & Bill Splitter

- **Expense Books:** create isolated books for projects, trips or events (e.g., *Painting Cost*, *Trip Budget*) with their own income, expenses, totals, charts and one-tap **PDF export**.
- **Bill Splitter:** add group members, split expenses equally or with custom amounts, review **Balances** and **Summary** tabs, see exactly who owes whom and record settlements.

### Analytics & reports

- Interactive charts powered by `react-native-gifted-charts` covering daily, weekly and monthly trends, income vs. expense comparisons, and category breakdowns.
- **Spending Heatmap Calendar** to spot high-spend days at a glance.
- Dedicated **Daily**, **Weekly**, **Monthly** and full **Financial Reports** ready to view or export as PDF.
- Shareable milestone **certificate** generation.

### Security, backup & customization

- **App Lock:** protect your financial data with a custom PIN or device biometrics (`expo-local-authentication` & `expo-secure-store`).
- **Backup & Restore:** export your entire database as JSON (including recharge metadata) and restore it cleanly whenever you switch devices.
- **Data Cleanup** tools and customizable **themes** and profile name.
- **Optional Telegram integration** via the included `telegram-server/` backend and in-app settings.
- Built-in **Buy Me a Coffee** support screen so users can easily support ongoing development.

<p align="center"><img src="assets/readme/divider.svg" alt="" width="880" /></p>

## Screens

<p align="center">
  <a href="assets/store_screenshots/01_dashboard.png"><img src="assets/store_screenshots/01_dashboard.png" alt="Dashboard overview" width="23%" /></a>
  <a href="assets/store_screenshots/02_analytics_charts.png"><img src="assets/store_screenshots/02_analytics_charts.png" alt="Analytics and interactive charts" width="23%" /></a>
  <a href="assets/store_screenshots/03_expense_tracking.png"><img src="assets/store_screenshots/03_expense_tracking.png" alt="Expense tracking" width="23%" /></a>
  <a href="assets/store_screenshots/04_bill_splitting.png"><img src="assets/store_screenshots/04_bill_splitting.png" alt="Bill splitting" width="23%" /></a>
</p>
<p align="center">
  <a href="assets/store_screenshots/05_budget_overview.png"><img src="assets/store_screenshots/05_budget_overview.png" alt="Budget overview" width="23%" /></a>
  <a href="assets/store_screenshots/06_recharge_reminders.png"><img src="assets/store_screenshots/06_recharge_reminders.png" alt="Recharge reminders" width="23%" /></a>
  <a href="assets/store_screenshots/07_reports_export.png"><img src="assets/store_screenshots/07_reports_export.png" alt="Reports and PDF export" width="23%" /></a>
  <a href="assets/store_screenshots/08_settings_preferences.png"><img src="assets/store_screenshots/08_settings_preferences.png" alt="Settings and preferences" width="23%" /></a>
</p>
<p align="center"><sub>Tap any screenshot to open it in full resolution.</sub></p>

<p align="center"><img src="assets/readme/divider.svg" alt="" width="880" /></p>

## Build from source

### Prerequisites

- Node.js (LTS recommended) and npm
- Expo CLI (`npx expo`)
- Android Studio / emulator, Xcode (macOS), or a physical device with Expo Go / dev client

### Run locally

```bash
git clone https://github.com/Abhijith-0033/Gastos_expense.git
cd Gastos_expense
npm install
npx expo start
```

Platform-specific runs:

```bash
npx expo run:android
npx expo run:ios
npx expo start --web
```

### Build an Android APK (EAS Build)

```bash
eas build --platform android --profile preview
```

### Optional Telegram bot server

If you want to enable the Telegram integration, see `telegram-server/` and copy `telegram-server/.env.example` to `.env` with your own bot credentials. Never commit `.env` files, API tokens or signing keys.

<p align="center"><img src="assets/readme/divider.svg" alt="" width="880" /></p>

## Architecture

<p align="center">
  <img src="https://img.shields.io/badge/Expo-54-000020?style=flat-square&logo=expo&logoColor=white" alt="Expo 54" />
  <img src="https://img.shields.io/badge/React%20Native-0.81-333333?style=flat-square&logo=react&logoColor=61DAFB" alt="React Native" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/SQLite-expo--sqlite-333333?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/TanStack%20Query-5-FF4154?style=flat-square" alt="TanStack Query" />
  <img src="https://img.shields.io/badge/Expo%20Router-6-333333?style=flat-square" alt="Expo Router" />
  <img src="https://img.shields.io/badge/Reanimated-4-333333?style=flat-square" alt="Reanimated" />
</p>

Gastos uses file-based routing via **Expo Router** with React Compiler enabled, backed by a modular local-first SQLite engine:

- **`app/`** — Screens and routes organized by feature (`(tabs)`, `bill-splitter`, `books`, `chit-funds`, `debt-tracker`, `emi-tracker`, `future-calendar`, `reports`, `scheduled-expenses`, `security`, `sinking-funds`, `support`, `tax-planner`, `upcoming-bills`).
- **`components/`** — Reusable UI components, charts, calendar heatmap, bill-splitter tabs and side panel.
- **`services/`** — Database layer (`expo-sqlite`), bill splitter engine, backup/export and feature services.
- **`src/`** — Domain engines including `scheduled/ScheduledExpenseEngine.js` and `support/` (Buy Me a Coffee flow).
- **`context/` & `hooks/`** — Shared app state, theming and custom hooks.
- **`theme/` & `constants/`** — Centralized design tokens, colors, typography and error messages.
- **`telegram-server/`** — Optional companion backend for Telegram bot webhooks and commands.

<p align="center"><img src="assets/readme/divider.svg" alt="" width="880" /></p>

## Data safety & privacy

- **Local-first by default:** Your transactions, accounts, budgets, books, debts and reminders live on your device in SQLite. No cloud account is required to use Gastos.
- **Atomic operations:** Multi-step balance updates run inside SQLite transactions so your totals stay consistent even if an operation fails.
- **Additive schema updates:** Migrations are designed to preserve existing user data without destructive table resets.
- **On-device security:** Optional PIN and biometric lock keep sensitive financial information protected via `expo-secure-store` and `expo-local-authentication`.
- **Minimal permissions:** Audio recording, system overlay, and unrelated media permissions are explicitly blocked in `app.json`.

## Contributing

Issues and pull requests are welcome. Before opening a PR, please follow the existing project structure and design tokens, run `npm run lint`, and keep secrets, `.env` files, signing keys and build outputs out of commits.

## Support

If Gastos helps you stay on top of your finances, you can support its development right inside the app via the **Buy Me a Coffee** screen (**Settings → Support**).

## License

Private / All rights reserved unless otherwise specified by the repository owner.

<p align="center"><img src="assets/readme/divider.svg" alt="" width="880" /></p>
