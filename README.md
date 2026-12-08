# Chelav — Personal Finance OS (Neon Serverless Postgres + Drizzle ORM)

A fast, multi-user personal finance web application built with **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS**, **Recharts**, **NextAuth.js (Google OAuth)**, **Neon Serverless Postgres**, **Drizzle ORM**, and **WebAuthn Biometric App-Lock**.

## Features

- **Transactions & Quick Add**: Expense, Income, Credit Card Rent (with separate platform fee & bank/GST breakdown), two-sided Account/Card Transfers, Edit/Delete with atomic SQL balance reversal, optimistic UI updates, and bulk CSV import/export.
- **Credit Cards & Accounts**: Credit limit utilization tracking, due date countdowns with month-end clamping, freeze/activate toggle, linked bank-to-card bill payments, and debit/wallet balance tracking.
- **Loans, Debts, Subscriptions & Rewards**: EMI progress tracking, personal IOU lent/borrowed settlements, recurring subscription renewal logging & pause/resume controls, cashback & redeemable gift card balances.
- **Reports & Budgets**: Daily, Weekly, Monthly, Yearly, and Custom date-range reports with category filtering, CSV/PDF export, and monthly category budget alerts.
- **Multi-User Isolation & Biometric Lock**: Every table is scoped by `user_email`, and users can optionally enable Fingerprint / Face ID / Windows Hello app-lock via WebAuthn with configurable idle timeouts.
- **Automated Due Reminders**: Vercel Cron (`/api/cron/due-reminders`) sends grouped credit card bill reminders (3 days and 1 day before due date) via Gmail SMTP (`nodemailer`).

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.local.example` to `.env.local` and fill in:
   - `NEXTAUTH_URL` and `NEXTAUTH_SECRET` (`openssl rand -base64 32`)
   - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (OAuth 2.0 Web Client with redirect URI `http://localhost:3000/api/auth/callback/google`)
   - `DATABASE_URL` (Neon Serverless Postgres connection string)
   - `CRON_SECRET`, `SMTP_USER`, and `SMTP_PASS` (Google App Password for automated due-date reminder emails)
   - Optional: `ALLOWED_EMAILS` (comma-separated whitelist; leave empty to allow any verified Google user), `RP_ID`, `RP_ORIGIN`
3. Push the Drizzle schema to Neon:
   ```bash
   npm run db:push
   ```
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
