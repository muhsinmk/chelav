import "server-only";
import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { creditCards, db, debitAccounts } from "@/db";
import { type DataCacheScope, userCacheTag } from "@/lib/cache-tags";
import {
  type BalanceDeltaPlan,
  collectTransactionBalanceDeltas,
  createEmptyBalanceDeltaPlan,
} from "@/lib/finance-logic";
import type { PaymentMode, TransactionType } from "@/types/finance";

export const paymentModeEnum = z.enum([
  "CREDIT_CARD",
  "DEBIT_CARD",
  "UPI",
  "CASH",
  "BANK_TRANSFER",
]);

export const transactionTypeEnum = z.enum([
  "EXPENSE",
  "INCOME",
  "RENT",
  "TRANSFER",
]);

export const positiveAmountSchema = z.coerce.number().finite().positive();

export const idSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, "Invalid record ID");

export const optionalIdSchema = z
  .string()
  .trim()
  .max(64)
  .regex(/^[A-Za-z0-9_-]*$/, "Invalid linked ID")
  .default("");

export const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");

export const optionalIsoDateSchema = z
  .union([z.literal(""), isoDateSchema])
  .default("");

export const shortTextSchema = z.string().trim().min(1).max(120);
export const optionalTextSchema = z.string().trim().max(500).default("");

export const logoKeySchema = z
  .string()
  .trim()
  .max(40)
  .regex(/^[a-z0-9-]*$/, "Invalid bank logo key")
  .default("");

export function invalidateUserCache(
  userEmail: string,
  scopes: DataCacheScope[] = ["all"]
) {
  for (const scope of scopes) {
    updateTag(userCacheTag(userEmail, scope));
  }
  revalidatePath("/", "layout");
}

export function clampNonNegative(n: number): number {
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

export interface AccountLookup {
  cards: Map<string, { id: string; cardName: string; last4: string }>;
  accounts: Map<string, { id: string; accountName: string; last4: string }>;
}

export function emptyAccountLookup(): AccountLookup {
  return { cards: new Map(), accounts: new Map() };
}

export async function fetchAccountLookup(
  userEmail: string
): Promise<AccountLookup> {
  const [cardRows, accountRows] = await Promise.all([
    db
      .select({
        id: creditCards.id,
        cardName: creditCards.cardName,
        last4: creditCards.last4,
      })
      .from(creditCards)
      .where(eq(creditCards.userEmail, userEmail)),
    db
      .select({
        id: debitAccounts.id,
        accountName: debitAccounts.accountName,
        last4: debitAccounts.last4,
      })
      .from(debitAccounts)
      .where(eq(debitAccounts.userEmail, userEmail)),
  ]);

  return {
    cards: new Map(cardRows.map((c) => [c.id, c])),
    accounts: new Map(accountRows.map((a) => [a.id, a])),
  };
}

function formatAccountLabel(name: string, last4: string): string {
  return last4 ? `${name} (••${last4})` : name;
}

export function resolveAccountLabel(
  lookup: AccountLookup,
  accountId: string,
  preferCard: boolean
): string {
  if (!accountId) return "";
  if (preferCard) {
    const card = lookup.cards.get(accountId);
    if (card) return formatAccountLabel(card.cardName, card.last4);
  }
  const acc = lookup.accounts.get(accountId);
  if (acc) return formatAccountLabel(acc.accountName, acc.last4);
  const card = lookup.cards.get(accountId);
  return card ? formatAccountLabel(card.cardName, card.last4) : "";
}

export function buildCardDeltaUpdate(
  userEmail: string,
  cardId: string,
  deltaUsed: number,
  now: string
) {
  return db
    .update(creditCards)
    .set({
      usedAmount: sql`GREATEST(0, ${creditCards.usedAmount} + ${deltaUsed})`,
      availableBalance: sql`GREATEST(0, ${creditCards.creditLimit} - GREATEST(0, ${creditCards.usedAmount} + ${deltaUsed}))`,
      updatedAt: now,
    })
    .where(
      and(eq(creditCards.id, cardId), eq(creditCards.userEmail, userEmail))
    );
}

export function buildDebitDeltaUpdate(
  userEmail: string,
  accountId: string,
  deltaBalance: number,
  deltaInflow: number,
  deltaOutflow: number,
  now: string
) {
  return db
    .update(debitAccounts)
    .set({
      currentBalance: sql`${debitAccounts.currentBalance} + ${deltaBalance}`,
      totalInflow: sql`GREATEST(0, ${debitAccounts.totalInflow} + ${deltaInflow})`,
      totalOutflow: sql`GREATEST(0, ${debitAccounts.totalOutflow} + ${deltaOutflow})`,
      updatedAt: now,
    })
    .where(
      and(
        eq(debitAccounts.id, accountId),
        eq(debitAccounts.userEmail, userEmail)
      )
    );
}

interface TransactionBalancePayload {
  type: TransactionType;
  amount: number;
  baseRentAmount?: number;
  paymentMode: PaymentMode;
  accountId: string;
  toAccountId?: string;
}

function planToBalanceOps(
  userEmail: string,
  plan: BalanceDeltaPlan,
  now: string
): Promise<unknown>[] {
  const ops: Promise<unknown>[] = [];
  for (const [cardId, deltaUsed] of plan.cardDeltas.entries()) {
    ops.push(buildCardDeltaUpdate(userEmail, cardId, deltaUsed, now));
  }
  for (const [accountId, d] of plan.debitDeltas.entries()) {
    ops.push(
      buildDebitDeltaUpdate(
        userEmail,
        accountId,
        d.balance,
        d.inflow,
        d.outflow,
        now
      )
    );
  }
  return ops;
}

export function buildBalanceEffectPromises(
  userEmail: string,
  lookup: AccountLookup,
  tx: TransactionBalancePayload,
  direction: 1 | -1,
  now: string
): Promise<unknown>[] {
  const plan = collectTransactionBalanceDeltas(
    {
      hasCard: (id) => lookup.cards.has(id),
      hasDebit: (id) => lookup.accounts.has(id),
    },
    tx,
    direction
  );
  return planToBalanceOps(userEmail, plan, now);
}

/**
 * Computes net card and bank balance updates when editing a transaction so unchanged
 * accounts produce zero writes and amounts adjust atomically in one SQL update.
 */
export function buildUpdateBalanceDeltaPromises(
  userEmail: string,
  lookup: AccountLookup,
  prevTx: TransactionBalancePayload,
  nextTx: TransactionBalancePayload,
  now: string
): Promise<unknown>[] {
  const accountLookup = {
    hasCard: (id: string) => lookup.cards.has(id),
    hasDebit: (id: string) => lookup.accounts.has(id),
  };
  const plan = createEmptyBalanceDeltaPlan();
  collectTransactionBalanceDeltas(accountLookup, prevTx, -1, plan);
  collectTransactionBalanceDeltas(accountLookup, nextTx, 1, plan);
  return planToBalanceOps(userEmail, plan, now);
}

export function buildClearPrimaryOp(
  table: typeof creditCards | typeof debitAccounts,
  userEmail: string,
  now: string,
  excludeId?: string
) {
  const filters = [eq(table.userEmail, userEmail), eq(table.isPrimary, true)];
  if (excludeId) filters.push(ne(table.id, excludeId));
  return db
    .update(table)
    .set({ isPrimary: false, updatedAt: now })
    .where(and(...filters));
}
