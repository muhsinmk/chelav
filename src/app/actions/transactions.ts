"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, transactions } from "@/db";
import { requireUserEmail } from "@/lib/auth";
import {
  buildBalanceEffectPromises,
  buildUpdateBalanceDeltaPromises,
  emptyAccountLookup,
  fetchAccountLookup,
  idSchema,
  invalidateUserCache,
} from "./_shared";
import {
  buildTransactionRecord,
  type TransactionInput,
  transactionSchema,
  validateTransferAccounts,
} from "@/lib/transaction-sync-server";
import { generateId } from "@/lib/utils";
import type { PaymentMode, TransactionType } from "@/types/finance";

export async function addTransactionAction(input: TransactionInput) {
  const userEmail = await requireUserEmail();
  const parsed = transactionSchema.parse(input);
  validateTransferAccounts(parsed);

  const needsLookup = Boolean(parsed.account_id || parsed.to_account_id);
  const lookup = needsLookup
    ? await fetchAccountLookup(userEmail)
    : emptyAccountLookup();
  const id = generateId("TX");
  const now = new Date().toISOString();
  const { totalAmount, values } = buildTransactionRecord(
    id,
    userEmail,
    parsed,
    lookup,
    now
  );

  const balanceOps = buildBalanceEffectPromises(
    userEmail,
    lookup,
    {
      type: parsed.type,
      amount: totalAmount,
      baseRentAmount: values.baseRentAmount,
      paymentMode: parsed.payment_mode,
      accountId: parsed.account_id,
      toAccountId: values.toAccountId,
    },
    1,
    now
  );

  await Promise.all([db.insert(transactions).values(values), ...balanceOps]);

  invalidateUserCache(
    userEmail,
    balanceOps.length > 0
      ? ["transactions", "cards", "accounts"]
      : ["transactions"]
  );
  return { ok: true, id };
}

export async function updateTransactionAction(
  id: string,
  input: TransactionInput
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const parsed = transactionSchema.parse(input);
  validateTransferAccounts(parsed);

  const [existingRows, lookup] = await Promise.all([
    db
      .select()
      .from(transactions)
      .where(
        and(eq(transactions.id, validId), eq(transactions.userEmail, userEmail))
      ),
    fetchAccountLookup(userEmail),
  ]);

  const existing = existingRows[0];
  if (!existing) throw new Error("Transaction not found");

  const now = new Date().toISOString();
  const { totalAmount, values } = buildTransactionRecord(
    validId,
    userEmail,
    parsed,
    lookup,
    existing.createdAt || now
  );

  const deltaOps = buildUpdateBalanceDeltaPromises(
    userEmail,
    lookup,
    {
      type: existing.type as TransactionType,
      amount: existing.amount,
      baseRentAmount: existing.baseRentAmount,
      paymentMode: existing.paymentMode as PaymentMode,
      accountId: existing.accountId,
      toAccountId: existing.toAccountId,
    },
    {
      type: parsed.type,
      amount: totalAmount,
      baseRentAmount: values.baseRentAmount,
      paymentMode: parsed.payment_mode,
      accountId: parsed.account_id,
      toAccountId: values.toAccountId,
    },
    now
  );

  await Promise.all([
    db
      .update(transactions)
      .set(values)
      .where(
        and(eq(transactions.id, validId), eq(transactions.userEmail, userEmail))
      ),
    ...deltaOps,
  ]);

  invalidateUserCache(
    userEmail,
    deltaOps.length > 0
      ? ["transactions", "cards", "accounts"]
      : ["transactions"]
  );
  return { ok: true };
}

export async function importTransactionsAction(rowsInput: TransactionInput[]) {
  const userEmail = await requireUserEmail();
  const parsedRows = z
    .array(transactionSchema)
    .min(1)
    .max(500)
    .parse(rowsInput);
  const needsLookup = parsedRows.some((r) =>
    Boolean(r.account_id || r.to_account_id)
  );
  const lookup = needsLookup
    ? await fetchAccountLookup(userEmail)
    : emptyAccountLookup();
  const now = new Date().toISOString();

  const valuesList = parsedRows.map(
    (parsed) =>
      buildTransactionRecord(generateId("TX"), userEmail, parsed, lookup, now)
        .values
  );

  await db.insert(transactions).values(valuesList);
  invalidateUserCache(userEmail, ["transactions"]);
  return { ok: true, importedCount: valuesList.length };
}
