# FinLedger — Personal Finance OS (Google Sheets DB)

A zero-database personal finance web application built with **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS**, **Recharts**, **NextAuth.js (Google OAuth)**, and **Google Sheets API v4**.

## Features

- **Transactions & Quick Add**: Expense, Income, Credit Card Rent (with separate platform fee & bank/GST breakdown), two-sided Account/Card Transfers, Edit/Delete with automatic balance reversal, and bulk CSV import/export.
- **Credit Cards & Accounts**: Credit limit utilization tracking, due date countdowns, freeze/activate toggle, linked bank-to-card bill payments, and debit/wallet balance tracking.
- **Loans, Debts, Subscriptions & Rewards**: EMI progress tracking, personal IOU lent/borrowed settlements, recurring subscription renewal logging & pause/resume controls, cashback & redeemable gift card balances.
- **Reports & Budgets**: Daily, Weekly, Monthly, Yearly, and Custom date-range reports with category filtering, CSV/PDF export, and monthly category budget alerts.
- **Automated Sheet Bootstrap**: Missing worksheet tabs and header rows (`Transactions`, `Credit_Cards`, `Debit_Accounts`, `Loans_EMIs`, `Debts`, `Subscriptions`, `Rewards_Cashback`, `Budgets`) are created automatically on first load.

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.local.example` to `.env.local` and fill in:
   - `NEXTAUTH_URL` and `NEXTAUTH_SECRET` (`openssl rand -base64 32`)
   - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (OAuth 2.0 Web Client with redirect URI `http://localhost:3000/api/auth/callback/google`)
   - `ALLOWED_USER_EMAIL` (your whitelisted Google email)
   - `GOOGLE_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, and `GOOGLE_PRIVATE_KEY` (share the Google Sheet with the service account email as **Editor**)
3. Optional email reminders: paste `scripts/apps-script-reminders.gs` into **Google Sheet → Extensions → Apps Script** and configure a daily time-driven trigger for `sendCreditCardDueReminders`.
4. Run locally:
   ```bash
   npm run dev
   ```
5. Verify checks:
   ```bash
   npm test
   npm run lint
   npm run build
   ```
