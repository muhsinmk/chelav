import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, transactions } from "@/db";
import type { DataCacheScope } from "@/lib/cache-tags";
import {
  collectTransactionBalanceDeltas,
  createEmptyBalanceDeltaPlan,
} from "@/lib/finance-logic";
import { generateId } from "@/lib/utils";
import {
  type AccountLookup,
  clampNonNegative,
  emptyAccountLookup,
  fetchAccountLookup,
  isoDateSchema,
  optionalIdSchema,
  optionalTextSchema,
  paymentModeEnum,
  planToBalanceOps,
  resolveAccountLabel,
  shortTextSchema,
  transactionTypeEnum,
} from "@/app/actions/_shared";

export const clientRequestIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[A-Za-z0-9_-]+$/, "Invalid client request ID");

export const transactionSchema = z.object({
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
  client_request_id: z
    .string()
    .trim()
    .max(80)
    .regex(/^[A-Za-z0-9_-]*$/, "Invalid client request ID")
    .default(""),
});

export type TransactionInput = z.input<typeof transactionSchema>;
export type ParsedTransactionInput = z.infer<typeof transactionSchema>;

export function validateTransferAccounts(parsed: ParsedTransactionInput) {
  if (
    (parsed.type === "TRANSFER" || parsed.type === "RENT") &&
    parsed.account_id &&
    parsed.to_account_id &&
    parsed.account_id === parsed.to_account_id
  ) {
    throw new Error("Source and destination accounts cannot be the same.");
  }
}

export function buildTransactionRecord(
  id: string,
  userEmail: string,
  parsed: ParsedTransactionInput,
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
    ? (parsed.to_account_id === "__WIFE_CASH__"
        ? "Wife's Cash"
        : resolveAccountLabel(lookup, parsed.to_account_id, false)) ||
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
      clientRequestId: parsed.client_request_id || "",
    },
  };
}

export const syncBatchRequestSchema = z.object({
  items: z
    .array(
      z.object({
        clientRequestId: clientRequestIdSchema,
        payload: z.unknown(),
      })
    )
    .min(1)
    .max(50),
});

export interface SyncItemResult {
  clientRequestId: string;
  id?: string;
  status: "SYNCED" | "DUPLICATE" | "FAILED";
  error?: string;
}

/**
 * Idempotently persists a batch of client-queued transactions for `userEmail`.
 * Uses `(user_email, client_request_id)` conflict detection so concurrent or
 * retried offline flushes never insert duplicates or double-apply balance deltas.
 */
export async function syncTransactionBatchForUser(
  userEmail: string,
  rawItems: Array<{ clientRequestId: string; payload: unknown }>
): Promise<{
  results: SyncItemResult[];
  changedScopes: DataCacheScope[];
}> {
  const results: SyncItemResult[] = [];
  const validItems: Array<{
    index: number;
    clientRequestId: string;
    parsed: ParsedTransactionInput;
  }> = [];

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    try {
      const reqId = clientRequestIdSchema.parse(item.clientRequestId);
      const parsed = transactionSchema.parse(
        typeof item.payload === "object" && item.payload !== null
          ? { ...item.payload, client_request_id: reqId }
          : item.payload
      );
      validateTransferAccounts(parsed);
      validItems.push({ index: i, clientRequestId: reqId, parsed });
    } catch (err) {
      results[i] = {
        clientRequestId: item.clientRequestId,
        status: "FAILED",
        error: err instanceof Error ? err.message : "Invalid transaction data",
      };
    }
  }

  if (validItems.length === 0) {
    return { results, changedScopes: [] };
  }

  const reqIds = Array.from(new Set(validItems.map((v) => v.clientRequestId)));
  const needsLookup = validItems.some((v) =>
    Boolean(v.parsed.account_id || v.parsed.to_account_id)
  );

  const [existingRows, lookup] = await Promise.all([
    db
      .select({
        id: transactions.id,
        clientRequestId: transactions.clientRequestId,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userEmail, userEmail),
          inArray(transactions.clientRequestId, reqIds)
        )
      ),
    needsLookup
      ? fetchAccountLookup(userEmail)
      : Promise.resolve(emptyAccountLookup()),
  ]);

  const existingByReqId = new Map(
    existingRows.map((r) => [r.clientRequestId, r.id])
  );
  const seenInBatch = new Set<string>();
  const now = new Date().toISOString();
  const pendingInserts: Array<{
    index: number;
    clientRequestId: string;
    parsed: ParsedTransactionInput;
    totalAmount: number;
    values: ReturnType<typeof buildTransactionRecord>["values"];
  }> = [];

  for (const item of validItems) {
    const existingId = existingByReqId.get(item.clientRequestId);
    if (existingId || seenInBatch.has(item.clientRequestId)) {
      results[item.index] = {
        clientRequestId: item.clientRequestId,
        id: existingId,
        status: "DUPLICATE",
      };
      continue;
    }
    seenInBatch.add(item.clientRequestId);
    const txId = generateId("TX");
    const built = buildTransactionRecord(
      txId,
      userEmail,
      item.parsed,
      lookup,
      now
    );
    pendingInserts.push({
      index: item.index,
      clientRequestId: item.clientRequestId,
      parsed: item.parsed,
      totalAmount: built.totalAmount,
      values: built.values,
    });
  }

  if (pendingInserts.length === 0) {
    return { results, changedScopes: [] };
  }

  const insertedRows = await db
    .insert(transactions)
    .values(pendingInserts.map((p) => p.values))
    .onConflictDoNothing()
    .returning({
      id: transactions.id,
      clientRequestId: transactions.clientRequestId,
    });

  const insertedByReqId = new Map(
    insertedRows.map((r) => [r.clientRequestId, r.id])
  );

  const balancePlan = createEmptyBalanceDeltaPlan();
  const accountLookup = {
    hasCard: (id: string) => lookup.cards.has(id),
    hasDebit: (id: string) => lookup.accounts.has(id),
  };

  for (const item of pendingInserts) {
    const insertedId = insertedByReqId.get(item.clientRequestId);
    if (!insertedId) {
      results[item.index] = {
        clientRequestId: item.clientRequestId,
        status: "DUPLICATE",
      };
      continue;
    }

    results[item.index] = {
      clientRequestId: item.clientRequestId,
      id: insertedId,
      status: "SYNCED",
    };

    collectTransactionBalanceDeltas(
      accountLookup,
      {
        type: item.parsed.type,
        amount: item.totalAmount,
        baseRentAmount: item.values.baseRentAmount,
        paymentMode: item.parsed.payment_mode,
        accountId: item.parsed.account_id,
        toAccountId: item.values.toAccountId,
      },
      1,
      balancePlan
    );
  }

  const balanceOps = planToBalanceOps(userEmail, balancePlan, now);
  if (balanceOps.length > 0) {
    await Promise.all(balanceOps);
  }

  const changedScopes: DataCacheScope[] =
    insertedRows.length === 0
      ? []
      : balanceOps.length > 0
        ? ["transactions", "cards", "accounts"]
        : ["transactions"];

  return { results, changedScopes };
}
