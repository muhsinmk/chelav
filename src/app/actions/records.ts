"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  budgets,
  categories,
  creditCards,
  db,
  debitAccounts,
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
