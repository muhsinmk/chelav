"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, transactions } from "@/db";
import { requireUserEmail } from "@/lib/auth";
import { generateId } from "@/lib/utils";
import type { PaymentMode, TransactionType } from "@/types/finance";
import {
  type AccountLookup,
  buildBalanceEffectPromises,
  buildUpdateBalanceDeltaPromises,
  clampNonNegative,
  emptyAccountLookup,
  fetchAccountLookup,
  idSchema,
  invalidateUserCache,
  isoDateSchema,
  optionalIdSchema,
  optionalTextSchema,
  paymentModeEnum,
  resolveAccountLabel,
  shortTextSchema,
  transactionTypeEnum,
} from "./_shared";

const transactionSchema = z.object({
  date: isoDateSchema,
  type: transactionTypeEnum,
  category: shortTextSchema,
  amount: z.coerce.number().finite().nonnegative(),
  base_rent_amount: z.coerce.number().finite().nonnegative().default(0),
  platform_fee: z.coerce.number().finite().nonnegative().default(0),
  bank_fee_gst: z.coerce.number().finite().nonnegative().default(0),
  rent_platform: z.string().trim().max(40).default(""),
  payment_mode: paymentModeEnum,
  account_id: optionalIdSchema,
  account_name: optionalTextSchema,
  to_account_id: optionalIdSchema,
  to_account_name: optionalTextSchema,
  tags: optionalTextSchema,
  notes: optionalTextSchema,
});

function validateTransferAccounts(parsed: z.infer<typeof transactionSchema>) {
  if (
    (parsed.type === "TRANSFER" || parsed.type === "RENT") &&
    parsed.account_id &&
    parsed.to_account_id &&
    parsed.account_id === parsed.to_account_id
  ) {
    throw new Error("Source and destination accounts cannot be the same.");
  }
}

function buildTransactionRecord(
  id: string,
  userEmail: string,
  parsed: z.infer<typeof transactionSchema>,
  lookup: AccountLookup,
  createdAt: string
) {
  const baseRent =
    parsed.type === "RENT" ? clampNonNegative(parsed.base_rent_amount) : 0;
  const platformFee =
    parsed.type === "RENT" ? clampNonNegative(parsed.platform_fee) : 0;
  const bankFeeGst =
    parsed.type === "RENT" ? clampNonNegative(parsed.bank_fee_gst) : 0;

  const totalAmount =
    parsed.type === "RENT"
      ? baseRent + platformFee + bankFeeGst
      : clampNonNegative(parsed.amount);

  const srcLabel =
    resolveAccountLabel(
      lookup,
      parsed.account_id,
      parsed.payment_mode === "CREDIT_CARD"
    ) ||
    (parsed.payment_mode === "CASH" ? "Cash In Hand" : parsed.account_name);

  const hasDestination = parsed.type === "TRANSFER" || parsed.type === "RENT";

  const destLabel = hasDestination
    ? resolveAccountLabel(lookup, parsed.to_account_id, false) ||
      parsed.to_account_name
    : "";

  const displayAccountName =
    hasDestination && srcLabel && destLabel
      ? `${srcLabel} → ${destLabel}`
      : srcLabel;

  return {
    totalAmount,
    values: {
      id,
      userEmail,
      date: parsed.date,
      type: parsed.type,
      category:
        parsed.type === "RENT"
          ? "Rent"
          : parsed.type === "TRANSFER"
            ? parsed.category || "Transfer"
            : parsed.category,
      amount: totalAmount,
      baseRentAmount: baseRent,
      platformFee,
      bankFeeGst,
      rentPlatform: parsed.type === "RENT" ? parsed.rent_platform : "",
      paymentMode: parsed.payment_mode,
      accountId: parsed.account_id,
      accountName: displayAccountName,
      tags: parsed.tags,
      notes: parsed.notes,
      createdAt,
      toAccountId: hasDestination ? parsed.to_account_id : "",
      toAccountName: destLabel,
    },
  };
}

export async function addTransactionAction(
  input: z.input<typeof transactionSchema>
) {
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
  input: z.input<typeof transactionSchema>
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

export async function importTransactionsAction(
  rowsInput: z.input<typeof transactionSchema>[]
) {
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
