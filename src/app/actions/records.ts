"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  budgets,
  categories,
  creditCards,
  db,
  debitAccounts,
  debtPeople,
  debts,
  loansEmis,
  rewardsCashback,
  subscriptions,
  transactions,
} from "@/db";
import { requireUserEmail } from "@/lib/auth";
import type { DataCacheScope } from "@/lib/cache-tags";
import { RECORD_TABLES } from "@/lib/data";
import type { PaymentMode, TransactionType } from "@/types/finance";
import {
  buildBalanceEffectPromises,
  emptyAccountLookup,
  fetchAccountLookup,
  idSchema,
  invalidateUserCache,
} from "./_shared";

const recordTableEnum = z.enum([
  RECORD_TABLES.TRANSACTIONS,
  RECORD_TABLES.CREDIT_CARDS,
  RECORD_TABLES.DEBIT_ACCOUNTS,
  RECORD_TABLES.LOANS_EMIS,
  RECORD_TABLES.DEBTS,
  RECORD_TABLES.SUBSCRIPTIONS,
  RECORD_TABLES.REWARDS_CASHBACK,
  RECORD_TABLES.BUDGETS,
]);

const SIMPLE_TABLE_MAP = {
  [RECORD_TABLES.CREDIT_CARDS]: {
    table: creditCards,
    scope: "cards" as DataCacheScope,
  },
  [RECORD_TABLES.DEBIT_ACCOUNTS]: {
    table: debitAccounts,
    scope: "accounts" as DataCacheScope,
  },
  [RECORD_TABLES.LOANS_EMIS]: {
    table: loansEmis,
    scope: "loans" as DataCacheScope,
  },
  [RECORD_TABLES.DEBTS]: {
    table: debts,
    scope: "debts" as DataCacheScope,
  },
  [RECORD_TABLES.SUBSCRIPTIONS]: {
    table: subscriptions,
    scope: "subscriptions" as DataCacheScope,
  },
  [RECORD_TABLES.REWARDS_CASHBACK]: {
    table: rewardsCashback,
    scope: "rewards" as DataCacheScope,
  },
  [RECORD_TABLES.BUDGETS]: {
    table: budgets,
    scope: "budgets" as DataCacheScope,
  },
} as const;

export async function deleteRecordAction(tabName: string, id: string) {
  const userEmail = await requireUserEmail();
  const validTab = recordTableEnum.parse(tabName);
  const validId = idSchema.parse(id);
  const now = new Date().toISOString();

  if (validTab === RECORD_TABLES.TRANSACTIONS) {
    const txRows = await db
      .select()
      .from(transactions)
      .where(
        and(eq(transactions.id, validId), eq(transactions.userEmail, userEmail))
      );
    const tx = txRows[0];
    if (!tx) throw new Error("Transaction not found");

    const needsLookup = Boolean(tx.accountId || tx.toAccountId);
    const lookup = needsLookup
      ? await fetchAccountLookup(userEmail)
      : emptyAccountLookup();

    const reversalOps = buildBalanceEffectPromises(
      userEmail,
      lookup,
      {
        type: tx.type as TransactionType,
        amount: tx.amount,
        baseRentAmount: tx.baseRentAmount,
        paymentMode: tx.paymentMode as PaymentMode,
        accountId: tx.accountId,
        toAccountId: tx.toAccountId,
      },
      -1,
      now
    );

    await Promise.all([
      db
        .delete(transactions)
        .where(
          and(
            eq(transactions.id, validId),
            eq(transactions.userEmail, userEmail)
          )
        ),
      ...reversalOps,
    ]);

    invalidateUserCache(
      userEmail,
      reversalOps.length > 0
        ? ["transactions", "cards", "accounts"]
        : ["transactions"]
    );
    return { ok: true };
  }

  if (validTab === RECORD_TABLES.DEBIT_ACCOUNTS) {
    const deleted = await db
      .delete(debitAccounts)
      .where(
        and(
          eq(debitAccounts.id, validId),
          eq(debitAccounts.userEmail, userEmail)
        )
      )
      .returning({ id: debitAccounts.id });
    if (deleted.length === 0) throw new Error("Debit account not found");

    const remaining = await db
      .select({ id: debitAccounts.id, isPrimary: debitAccounts.isPrimary })
      .from(debitAccounts)
      .where(eq(debitAccounts.userEmail, userEmail));

    let primaryId = remaining.find((a) => a.isPrimary)?.id ?? "";
    const cleanupOps: Promise<unknown>[] = [];

    if (!primaryId && remaining[0]) {
      primaryId = remaining[0].id;
      cleanupOps.push(
        db
          .update(debitAccounts)
          .set({ isPrimary: true, updatedAt: now })
          .where(
            and(
              eq(debitAccounts.id, primaryId),
              eq(debitAccounts.userEmail, userEmail)
            )
          )
      );
    }

    cleanupOps.push(
      db
        .update(loansEmis)
        .set(
          primaryId
            ? { creditAccountId: primaryId }
            : { creditMode: "NONE", creditAccountId: "" }
        )
        .where(
          and(
            eq(loansEmis.userEmail, userEmail),
            eq(loansEmis.creditAccountId, validId)
          )
        ),
      db
        .update(debts)
        .set({ sourceAccountId: "" })
        .where(
          and(
            eq(debts.userEmail, userEmail),
            eq(debts.sourceAccountId, validId)
          )
        ),
      db
        .update(debts)
        .set({ settledAccountId: "" })
        .where(
          and(
            eq(debts.userEmail, userEmail),
            eq(debts.settledAccountId, validId)
          )
        )
    );

    await Promise.all(cleanupOps);
    invalidateUserCache(userEmail, ["accounts", "loans", "debts"]);
    return { ok: true };
  }

  if (validTab === RECORD_TABLES.CREDIT_CARDS) {
    const deleted = await db
      .delete(creditCards)
      .where(
        and(eq(creditCards.id, validId), eq(creditCards.userEmail, userEmail))
      )
      .returning({ id: creditCards.id });
    if (deleted.length === 0) throw new Error("Credit card not found");

    const remaining = await db
      .select({ id: creditCards.id, isPrimary: creditCards.isPrimary })
      .from(creditCards)
      .where(eq(creditCards.userEmail, userEmail));

    const cleanupOps: Promise<unknown>[] = [];
    if (remaining.length > 0 && !remaining.some((c) => c.isPrimary)) {
      cleanupOps.push(
        db
          .update(creditCards)
          .set({ isPrimary: true, updatedAt: now })
          .where(
            and(
              eq(creditCards.id, remaining[0].id),
              eq(creditCards.userEmail, userEmail)
            )
          )
      );
    }

    cleanupOps.push(
      db
        .update(loansEmis)
        .set({ linkedCardId: "" })
        .where(
          and(
            eq(loansEmis.userEmail, userEmail),
            eq(loansEmis.linkedCardId, validId)
          )
        ),
      db
        .update(debts)
        .set({ sourceAccountId: "" })
        .where(
          and(
            eq(debts.userEmail, userEmail),
            eq(debts.sourceAccountId, validId)
          )
        ),
      db
        .update(debts)
        .set({ settledAccountId: "" })
        .where(
          and(
            eq(debts.userEmail, userEmail),
            eq(debts.settledAccountId, validId)
          )
        )
    );

    await Promise.all(cleanupOps);
    invalidateUserCache(userEmail, ["cards", "loans", "debts"]);
    return { ok: true };
  }

  const entry = SIMPLE_TABLE_MAP[validTab];
  await db
    .delete(entry.table)
    .where(
      and(eq(entry.table.id, validId), eq(entry.table.userEmail, userEmail))
    );

  invalidateUserCache(userEmail, [entry.scope]);
  return { ok: true };
}

export async function clearAllUserDataAction(input: { confirmText: string }) {
  const userEmail = await requireUserEmail();
  const parsed = z.object({ confirmText: z.literal("DELETE") }).parse(input);
  void parsed;

  await Promise.all([
    db.delete(transactions).where(eq(transactions.userEmail, userEmail)),
    db.delete(creditCards).where(eq(creditCards.userEmail, userEmail)),
    db.delete(debitAccounts).where(eq(debitAccounts.userEmail, userEmail)),
    db.delete(loansEmis).where(eq(loansEmis.userEmail, userEmail)),
    db.delete(debts).where(eq(debts.userEmail, userEmail)),
    db.delete(debtPeople).where(eq(debtPeople.userEmail, userEmail)),
    db.delete(subscriptions).where(eq(subscriptions.userEmail, userEmail)),
    db.delete(rewardsCashback).where(eq(rewardsCashback.userEmail, userEmail)),
    db.delete(budgets).where(eq(budgets.userEmail, userEmail)),
    db.delete(categories).where(eq(categories.userEmail, userEmail)),
  ]);

  invalidateUserCache(userEmail, ["all"]);
  return { ok: true };
}

export async function refreshDataAction() {
  const userEmail = await requireUserEmail();
  invalidateUserCache(userEmail, ["all"]);
  return { ok: true };
}
