# Chelav — Personal Finance OS (Neon Serverless Postgres + Drizzle ORM)

A fast, offline-resilient, multi-user personal finance PWA built with **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS**, **Recharts**, **NextAuth.js (Google OAuth)**, **Neon Serverless Postgres**, **Drizzle ORM**, and **WebAuthn Biometric + PIN App-Lock**.

## Features

- **Transactions, CC Rent & Payment History**:
  - Supports **Expense**, **Income**, **Credit Card Rent** (`CC Rent` with Rent Platform selection for **CRED**, **CheQ**, **super.money**, **NoBroker**, **PhonePe**, **Paytm**, etc., separate platform fee & bank/GST tracking, and optional base-rent account credit), and **Transfers**.
  - Payment mode icons (**Credit Card**, **Debit Card**, **UPI**, **Bank Transfer**, **Cash**), category icons, day-grouped (`Today` / `Yesterday`) monthly history, dedicated **Payment History** view with asset pre-filtering, atomic SQL balance updates/reversals, and CSV import/export.
- **Fast Offline & Slow-Network Outbox Sync**:
  - Uses a **Hybrid Fast-Track + Per-User IndexedDB Outbox (`chelav_offline_v1`)** with UUID `clientRequestId` idempotency keys enforced by a partial unique index `(user_email, client_request_id)` in Postgres.
  - Entries submitted offline or over slow connections (> 2.5s) are queued locally in milliseconds, displayed immediately with `Pending sync` badges, and batch-synced automatically via `POST /api/transactions/sync` on reconnect or app focus with zero duplicate entries or double balance deductions.
- **Mobile-First Selectors & UI**:
  - Bottom-sheet / desktop modal pickers for **all** `<Select>` controls (with automatic search on longer lists and coarse-pointer keyboard protection), multi-select **Tags** (`TagMultiSelect`), and searchable **Category Icons** (`CategoryIconPicker`).
- **Credit Cards & Bank Accounts**:
  - Credit limit utilization, card-network icons (`Visa`, `Mastercard`, `RuPay`, `Amex`, `Diners`), due-date reminders with month-end clamping, primary card/account defaults, freeze/activate toggle, linked bill payments, and clickable per-asset transaction drawers.
- **Flexible Loans & EMIs**:
  - Supports **Start / Monthly EMI** and distinct **Last EMI Amount**, optional fixed recurring **EMI Day of Month** (`1st`–`31st`), optional **End Date**, **Total Tenure vs. Date Range** validation with one-click fixes, ongoing loan **Already Paid EMIs** + **Original First EMI Date** schedule calculator, bulk past-EMI catch-up without account debit, and live **reducing-balance interest rate auto-calculation** from principal, tenure, and EMI amounts.
- **Debts, Subscriptions, Rewards, Categories & Budgets**:
  - Personal IOU lent/borrowed settlements, recurring subscription renewal & pause controls, cashback/gift-card tracking, custom **Category Master** with icon picker, and category-wise monthly **Budgets** with alerts.
- **Reports & Home Overview**:
  - **Week / Month / Year** period switching with historical offset navigation (`<` / `>`), Daily/Weekly/Monthly/Yearly/Custom reports, category filters, and CSV/PDF export (`jspdf` + `jspdf-autotable`).
- **Multi-User Isolation & App-Lock Security**:
  - Every table and `unstable_cache` / `revalidateTag` scope is partitioned by normalized `user_email`.
  - Optional **App-Lock** supporting WebAuthn passkeys (Fingerprint / Face ID / Windows Hello) with mandatory backup PIN/password setup, scrypt salted hashing, sliding-window brute-force rate limiting (`POST /api/webauthn/password/verify`), and idle/visibility re-locking.
- **Automated Due Reminders**:
  - Vercel Cron (`/api/cron/due-reminders`) sends grouped credit card bill reminders (3 days and 1 day before due date) via Gmail SMTP (`nodemailer`).

## Architecture Highlights

- **Server Persistence**: Drizzle ORM over `@neondatabase/serverless` (`src/db/schema.ts`), with per-user cache tags (`src/lib/cache-tags.ts`) and shared balance delta logic (`src/lib/finance-logic.ts`).
- **Offline Sync Route**: `POST /api/transactions/sync` (`src/app/api/transactions/sync/route.ts` + `src/lib/transaction-sync-server.ts`) processes batches up to 50 items using `.onConflictDoNothing().returning(...)` before applying net card/account balance deltas, and pauses cleanly on `401` session expiration without dropping queued entries.
- **Security Headers**: Strict CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security` configured in `next.config.mjs`.

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.local.example` to `.env.local` and configure:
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
   npm run lint
   npm run typecheck
   npm test
   npm run build
   ```
