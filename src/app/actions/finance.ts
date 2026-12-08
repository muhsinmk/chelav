"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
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
import { getCategoriesData, RECORD_TABLES } from "@/lib/data";
import { advanceDateByCycle } from "@/lib/finance-logic";
import { generateId, todayISO } from "@/lib/utils";
import type {
  CategoryItem,
  CategoryMasterType,
  PaymentMode,
  TransactionType,
} from "@/types/finance";

const paymentModeEnum = z.enum([
  "CREDIT_CARD",
  "DEBIT_CARD",
  "UPI",
  "CASH",
  "BANK_TRANSFER",
]);

const transactionTypeEnum = z.enum(["EXPENSE", "INCOME", "RENT", "TRANSFER"]);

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

const positiveAmountSchema = z.coerce.number().finite().positive();
const idSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, "Invalid record ID");
const optionalIdSchema = z
  .string()
  .trim()
  .max(64)
  .regex(/^[A-Za-z0-9_-]*$/, "Invalid linked ID")
  .default("");
const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");
const optionalIsoDateSchema = z
  .union([z.literal(""), isoDateSchema])
  .default("");
const shortTextSchema = z.string().trim().min(1).max(120);
const optionalTextSchema = z.string().trim().max(500).default("");
const logoKeySchema = z
  .string()
  .trim()
  .max(40)
  .regex(/^[a-z0-9-]*$/, "Invalid bank logo key")
  .default("");

function revalidateAll() {
  revalidatePath("/", "layout");
}

function clampNonNegative(n: number): number {
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

interface AccountLookup {
  cards: Map<string, { id: string; cardName: string; last4: string }>;
  accounts: Map<string, { id: string; accountName: string; last4: string }>;
}

function emptyAccountLookup(): AccountLookup {
  return { cards: new Map(), accounts: new Map() };
}

async function fetchAccountLookup(userEmail: string): Promise<AccountLookup> {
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

function resolveAccountLabel(
  lookup: AccountLookup,
  accountId: string,
  preferCard: boolean
): string {
  if (!accountId) return "";
  if (preferCard) {
    const card = lookup.cards.get(accountId);
    if (card) return `${card.cardName} (••${card.last4})`;
  }
  const acc = lookup.accounts.get(accountId);
  if (acc) return `${acc.accountName} (••${acc.last4})`;
  const card = lookup.cards.get(accountId);
  return card ? `${card.cardName} (••${card.last4})` : "";
}

function buildCardDeltaUpdate(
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

function buildDebitDeltaUpdate(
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
      currentBalance: sql`GREATEST(0, ${debitAccounts.currentBalance} + ${deltaBalance})`,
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

function buildBalanceEffectPromises(
  userEmail: string,
  lookup: AccountLookup,
  tx: {
    type: TransactionType;
    amount: number;
    paymentMode: PaymentMode;
    accountId: string;
    toAccountId?: string;
  },
  direction: 1 | -1,
  now: string
): Promise<unknown>[] {
  const amt = clampNonNegative(tx.amount) * direction;
  if (amt === 0) return [];
  const ops: Promise<unknown>[] = [];

  if (tx.type === "TRANSFER") {
    if (tx.accountId) {
      if (lookup.accounts.has(tx.accountId)) {
        ops.push(
          buildDebitDeltaUpdate(userEmail, tx.accountId, -amt, 0, amt, now)
        );
      } else if (lookup.cards.has(tx.accountId)) {
        ops.push(buildCardDeltaUpdate(userEmail, tx.accountId, amt, now));
      }
    }
    if (tx.toAccountId) {
      if (lookup.accounts.has(tx.toAccountId)) {
        ops.push(
          buildDebitDeltaUpdate(userEmail, tx.toAccountId, amt, amt, 0, now)
        );
      } else if (lookup.cards.has(tx.toAccountId)) {
        ops.push(buildCardDeltaUpdate(userEmail, tx.toAccountId, -amt, now));
      }
    }
    return ops;
  }

  if (!tx.accountId) return ops;

  if (tx.paymentMode === "CREDIT_CARD") {
    if (lookup.cards.has(tx.accountId)) {
      const deltaUsed = tx.type === "INCOME" ? -amt : amt;
      ops.push(buildCardDeltaUpdate(userEmail, tx.accountId, deltaUsed, now));
    }
    return ops;
  }

  if (lookup.accounts.has(tx.accountId)) {
    const isInflow = tx.type === "INCOME";
    ops.push(
      buildDebitDeltaUpdate(
        userEmail,
        tx.accountId,
        isInflow ? amt : -amt,
        isInflow ? amt : 0,
        isInflow ? 0 : amt,
        now
      )
    );
  }
  return ops;
}

const transactionSchema = z.object({
  date: isoDateSchema,
  type: transactionTypeEnum,
  category: shortTextSchema,
  amount: z.coerce.number().finite().nonnegative(),
  base_rent_amount: z.coerce.number().finite().nonnegative().default(0),
  platform_fee: z.coerce.number().finite().nonnegative().default(0),
  bank_fee_gst: z.coerce.number().finite().nonnegative().default(0),
  payment_mode: paymentModeEnum,
  account_id: optionalIdSchema,
  account_name: optionalTextSchema,
  to_account_id: optionalIdSchema,
  to_account_name: optionalTextSchema,
  tags: optionalTextSchema,
  notes: optionalTextSchema,
});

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
    ) || parsed.account_name;

  const destLabel =
    parsed.type === "TRANSFER"
      ? resolveAccountLabel(lookup, parsed.to_account_id, false) ||
        parsed.to_account_name
      : "";

  const displayAccountName =
    parsed.type === "TRANSFER" && srcLabel && destLabel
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
      paymentMode: parsed.payment_mode,
      accountId: parsed.account_id,
      accountName: displayAccountName,
      tags: parsed.tags,
      notes: parsed.notes,
      createdAt,
      toAccountId: parsed.type === "TRANSFER" ? parsed.to_account_id : "",
      toAccountName: destLabel,
    },
  };
}

export async function addTransactionAction(
  input: z.input<typeof transactionSchema>
) {
  const userEmail = await requireUserEmail();
  const parsed = transactionSchema.parse(input);
  if (
    parsed.type === "TRANSFER" &&
    parsed.account_id &&
    parsed.to_account_id &&
    parsed.account_id === parsed.to_account_id
  ) {
    throw new Error("Source and destination accounts cannot be the same.");
  }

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
      paymentMode: parsed.payment_mode,
      accountId: parsed.account_id,
      toAccountId: parsed.to_account_id,
    },
    1,
    now
  );

  await Promise.all([db.insert(transactions).values(values), ...balanceOps]);

  revalidateAll();
  return { ok: true, id };
}

export async function updateTransactionAction(
  id: string,
  input: z.input<typeof transactionSchema>
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const parsed = transactionSchema.parse(input);
  if (
    parsed.type === "TRANSFER" &&
    parsed.account_id &&
    parsed.to_account_id &&
    parsed.account_id === parsed.to_account_id
  ) {
    throw new Error("Source and destination accounts cannot be the same.");
  }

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
  const reversalOps = buildBalanceEffectPromises(
    userEmail,
    lookup,
    {
      type: existing.type as TransactionType,
      amount: existing.amount,
      paymentMode: existing.paymentMode as PaymentMode,
      accountId: existing.accountId,
      toAccountId: existing.toAccountId,
    },
    -1,
    now
  );
  if (reversalOps.length > 0) {
    await Promise.all(reversalOps);
  }

  const { totalAmount, values } = buildTransactionRecord(
    validId,
    userEmail,
    parsed,
    lookup,
    existing.createdAt || now
  );

  const applyOps = buildBalanceEffectPromises(
    userEmail,
    lookup,
    {
      type: parsed.type,
      amount: totalAmount,
      paymentMode: parsed.payment_mode,
      accountId: parsed.account_id,
      toAccountId: parsed.to_account_id,
    },
    1,
    now
  );

  await Promise.all([
    db
      .update(transactions)
      .set(values)
      .where(
        and(eq(transactions.id, validId), eq(transactions.userEmail, userEmail))
      ),
    ...applyOps,
  ]);

  revalidateAll();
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
  revalidateAll();
  return { ok: true, importedCount: valuesList.length };
}

const cardSchema = z.object({
  card_name: shortTextSchema,
  issuer: shortTextSchema,
  last4: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Last 4 must be 4 digits"),
  credit_limit: z.coerce.number().finite().positive(),
  used_amount: z.coerce.number().finite().nonnegative().default(0),
  statement_date: z.coerce.number().int().min(1).max(31),
  due_date: z.coerce.number().int().min(1).max(31),
  reward_rate_pct: z.coerce.number().finite().nonnegative().default(1),
  status: z.enum(["ACTIVE", "FROZEN"]).default("ACTIVE"),
  logo_key: logoKeySchema,
  is_primary: z.boolean().optional().default(false),
  card_network: z
    .enum(["VISA", "MASTERCARD", "RUPAY", "AMEX", "DINERS", "OTHER"])
    .or(z.literal(""))
    .optional()
    .default(""),
});

export async function addCreditCardAction(input: z.input<typeof cardSchema>) {
  const userEmail = await requireUserEmail();
  const p = cardSchema.parse(input);
  const id = generateId("CC");
  const now = new Date().toISOString();
  const used = clampNonNegative(p.used_amount);
  const avail = clampNonNegative(p.credit_limit - used);

  const ops: Promise<unknown>[] = [];
  if (p.is_primary) {
    ops.push(
      db
        .update(creditCards)
        .set({ isPrimary: false, updatedAt: now })
        .where(
          and(
            eq(creditCards.userEmail, userEmail),
            eq(creditCards.isPrimary, true)
          )
        )
    );
  }

  ops.push(
    db.insert(creditCards).values({
      id,
      userEmail,
      cardName: p.card_name,
      issuer: p.issuer,
      last4: p.last4,
      creditLimit: p.credit_limit,
      usedAmount: used,
      availableBalance: avail,
      statementDate: p.statement_date,
      dueDate: p.due_date,
      rewardRatePct: clampNonNegative(p.reward_rate_pct),
      status: p.status,
      updatedAt: now,
      logoKey: p.logo_key,
      isPrimary: p.is_primary,
      cardNetwork: p.card_network,
    })
  );

  await Promise.all(ops);
  revalidateAll();
  return { ok: true, id };
}

export async function updateCreditCardAction(
  id: string,
  input: z.input<typeof cardSchema>
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const p = cardSchema.parse(input);
  const now = new Date().toISOString();
  const used = clampNonNegative(p.used_amount);
  const avail = clampNonNegative(p.credit_limit - used);

  const existing = await db
    .select({ id: creditCards.id })
    .from(creditCards)
    .where(
      and(eq(creditCards.id, validId), eq(creditCards.userEmail, userEmail))
    );
  if (existing.length === 0) throw new Error("Credit card not found");

  const ops: Promise<unknown>[] = [];
  if (p.is_primary) {
    ops.push(
      db
        .update(creditCards)
        .set({ isPrimary: false, updatedAt: now })
        .where(
          and(
            eq(creditCards.userEmail, userEmail),
            ne(creditCards.id, validId),
            eq(creditCards.isPrimary, true)
          )
        )
    );
  }

  ops.push(
    db
      .update(creditCards)
      .set({
        cardName: p.card_name,
        issuer: p.issuer,
        last4: p.last4,
        creditLimit: p.credit_limit,
        usedAmount: used,
        availableBalance: avail,
        statementDate: p.statement_date,
        dueDate: p.due_date,
        rewardRatePct: clampNonNegative(p.reward_rate_pct),
        status: p.status,
        updatedAt: now,
        logoKey: p.logo_key,
        isPrimary: p.is_primary,
        cardNetwork: p.card_network,
      })
      .where(
        and(eq(creditCards.id, validId), eq(creditCards.userEmail, userEmail))
      )
  );

  await Promise.all(ops);
  revalidateAll();
  return { ok: true };
}

export async function setPrimaryCreditCardAction(id: string, isPrimary = true) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const nextPrimary = z.boolean().parse(isPrimary);
  const now = new Date().toISOString();

  const ops: Promise<unknown>[] = [];
  if (nextPrimary) {
    ops.push(
      db
        .update(creditCards)
        .set({ isPrimary: false, updatedAt: now })
        .where(
          and(
            eq(creditCards.userEmail, userEmail),
            ne(creditCards.id, validId),
            eq(creditCards.isPrimary, true)
          )
        )
    );
  }

  const updated = await db
    .update(creditCards)
    .set({ isPrimary: nextPrimary, updatedAt: now })
    .where(
      and(eq(creditCards.id, validId), eq(creditCards.userEmail, userEmail))
    )
    .returning({ id: creditCards.id });

  if (updated.length === 0) throw new Error("Credit card not found");
  if (ops.length > 0) await Promise.all(ops);

  revalidateAll();
  return { ok: true };
}

export async function recordCardBillPaymentAction(
  cardId: string,
  paymentAmount: number,
  sourceAccountId = ""
) {
  const userEmail = await requireUserEmail();
  const validCardId = idSchema.parse(cardId);
  const validSourceId = optionalIdSchema.parse(sourceAccountId);
  const amount = positiveAmountSchema.parse(paymentAmount);
  const now = new Date().toISOString();

  const [cardRows, accRows] = await Promise.all([
    db
      .select({
        id: creditCards.id,
        cardName: creditCards.cardName,
        last4: creditCards.last4,
      })
      .from(creditCards)
      .where(
        and(
          eq(creditCards.id, validCardId),
          eq(creditCards.userEmail, userEmail)
        )
      ),
    validSourceId
      ? db
          .select({
            id: debitAccounts.id,
            accountName: debitAccounts.accountName,
            last4: debitAccounts.last4,
          })
          .from(debitAccounts)
          .where(
            and(
              eq(debitAccounts.id, validSourceId),
              eq(debitAccounts.userEmail, userEmail)
            )
          )
      : Promise.resolve([]),
  ]);

  const card = cardRows[0];
  if (!card) throw new Error("Credit card not found");

  const ops: Promise<unknown>[] = [
    buildCardDeltaUpdate(userEmail, card.id, -amount, now),
  ];

  if (validSourceId) {
    const acc = accRows[0];
    if (!acc) throw new Error("Source bank account not found");

    ops.push(buildDebitDeltaUpdate(userEmail, acc.id, -amount, 0, amount, now));
    ops.push(
      db.insert(transactions).values({
        id: generateId("TX"),
        userEmail,
        date: todayISO(),
        type: "TRANSFER",
        category: "Credit Card Bill Payment",
        amount,
        baseRentAmount: 0,
        platformFee: 0,
        bankFeeGst: 0,
        paymentMode: "BANK_TRANSFER",
        accountId: acc.id,
        accountName: `${acc.accountName} (••${acc.last4}) → ${card.cardName} (••${card.last4})`,
        tags: "card-bill",
        notes: `Bill payment for ${card.cardName}`,
        createdAt: now,
        toAccountId: card.id,
        toAccountName: `${card.cardName} (••${card.last4})`,
      })
    );
  }

  await Promise.all(ops);
  revalidateAll();
  return { ok: true };
}

const debitAccountSchema = z.object({
  account_name: shortTextSchema,
  bank_name: shortTextSchema,
  account_type: z.enum(["SAVINGS", "CHECKING", "WALLET"]),
  last4: z
    .string()
    .trim()
    .regex(/^\d{1,4}$/, "Last 4 must be 1-4 digits"),
  current_balance: z.coerce.number().finite().nonnegative().default(0),
  logo_key: logoKeySchema,
  is_primary: z.boolean().optional().default(false),
});

export async function addDebitAccountAction(
  input: z.input<typeof debitAccountSchema>
) {
  const userEmail = await requireUserEmail();
  const p = debitAccountSchema.parse(input);
  const id = generateId("ACC");
  const now = new Date().toISOString();
  const safeBalance = clampNonNegative(p.current_balance);

  const ops: Promise<unknown>[] = [];
  if (p.is_primary) {
    ops.push(
      db
        .update(debitAccounts)
        .set({ isPrimary: false, updatedAt: now })
        .where(
          and(
            eq(debitAccounts.userEmail, userEmail),
            eq(debitAccounts.isPrimary, true)
          )
        )
    );
  }

  ops.push(
    db.insert(debitAccounts).values({
      id,
      userEmail,
      accountName: p.account_name,
      bankName: p.bank_name,
      accountType: p.account_type,
      last4: p.last4,
      currentBalance: safeBalance,
      totalInflow: safeBalance,
      totalOutflow: 0,
      updatedAt: now,
      logoKey: p.logo_key,
      isPrimary: p.is_primary,
    })
  );

  await Promise.all(ops);
  revalidateAll();
  return { ok: true, id };
}

export async function updateDebitAccountAction(
  id: string,
  input: z.input<typeof debitAccountSchema>
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const p = debitAccountSchema.parse(input);
  const now = new Date().toISOString();
  const safeBalance = clampNonNegative(p.current_balance);

  const existing = await db
    .select({ id: debitAccounts.id })
    .from(debitAccounts)
    .where(
      and(eq(debitAccounts.id, validId), eq(debitAccounts.userEmail, userEmail))
    );
  if (existing.length === 0) throw new Error("Debit account not found");

  const ops: Promise<unknown>[] = [];
  if (p.is_primary) {
    ops.push(
      db
        .update(debitAccounts)
        .set({ isPrimary: false, updatedAt: now })
        .where(
          and(
            eq(debitAccounts.userEmail, userEmail),
            ne(debitAccounts.id, validId),
            eq(debitAccounts.isPrimary, true)
          )
        )
    );
  }

  ops.push(
    db
      .update(debitAccounts)
      .set({
        accountName: p.account_name,
        bankName: p.bank_name,
        accountType: p.account_type,
        last4: p.last4,
        currentBalance: safeBalance,
        updatedAt: now,
        logoKey: p.logo_key,
        isPrimary: p.is_primary,
      })
      .where(
        and(
          eq(debitAccounts.id, validId),
          eq(debitAccounts.userEmail, userEmail)
        )
      )
  );

  await Promise.all(ops);
  revalidateAll();
  return { ok: true };
}

export async function setPrimaryDebitAccountAction(
  id: string,
  isPrimary = true
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const nextPrimary = z.boolean().parse(isPrimary);
  const now = new Date().toISOString();

  const ops: Promise<unknown>[] = [];
  if (nextPrimary) {
    ops.push(
      db
        .update(debitAccounts)
        .set({ isPrimary: false, updatedAt: now })
        .where(
          and(
            eq(debitAccounts.userEmail, userEmail),
            ne(debitAccounts.id, validId),
            eq(debitAccounts.isPrimary, true)
          )
        )
    );
  }

  const updated = await db
    .update(debitAccounts)
    .set({ isPrimary: nextPrimary, updatedAt: now })
    .where(
      and(eq(debitAccounts.id, validId), eq(debitAccounts.userEmail, userEmail))
    )
    .returning({ id: debitAccounts.id });

  if (updated.length === 0) throw new Error("Debit account not found");
  if (ops.length > 0) await Promise.all(ops);

  revalidateAll();
  return { ok: true };
}

const loanSchema = z.object({
  loan_name: shortTextSchema,
  lender: shortTextSchema,
  loan_type: z.enum(["PERSONAL_LOAN", "HOME_LOAN", "AUTO_LOAN", "CC_EMI"]),
  linked_card_id: optionalIdSchema,
  principal_amount: z.coerce.number().finite().positive(),
  interest_rate_pct: z.coerce.number().finite().nonnegative(),
  tenure_months: z.coerce.number().int().positive(),
  monthly_emi: z.coerce.number().finite().positive(),
  paid_installments: z.coerce.number().int().nonnegative().default(0),
  next_emi_date: isoDateSchema,
  status: z.enum(["ACTIVE", "CLOSED"]).optional(),
});

export async function addLoanEmiAction(input: z.input<typeof loanSchema>) {
  const userEmail = await requireUserEmail();
  const p = loanSchema.parse(input);
  const id = generateId("LOAN");
  const paid = Math.min(p.tenure_months, Math.max(0, p.paid_installments));
  const remaining = Math.max(0, p.tenure_months - paid);

  await db.insert(loansEmis).values({
    id,
    userEmail,
    loanName: p.loan_name,
    lender: p.lender,
    loanType: p.loan_type,
    linkedCardId: p.linked_card_id,
    principalAmount: p.principal_amount,
    interestRatePct: clampNonNegative(p.interest_rate_pct),
    tenureMonths: p.tenure_months,
    monthlyEmi: p.monthly_emi,
    paidInstallments: paid,
    remainingInstallments: remaining,
    nextEmiDate: p.next_emi_date,
    status: p.status ?? (remaining === 0 ? "CLOSED" : "ACTIVE"),
  });

  revalidateAll();
  return { ok: true, id };
}

export async function updateLoanEmiAction(
  id: string,
  input: z.input<typeof loanSchema>
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const p = loanSchema.parse(input);
  const paid = Math.min(p.tenure_months, Math.max(0, p.paid_installments));
  const remaining = Math.max(0, p.tenure_months - paid);

  const updated = await db
    .update(loansEmis)
    .set({
      loanName: p.loan_name,
      lender: p.lender,
      loanType: p.loan_type,
      linkedCardId: p.linked_card_id,
      principalAmount: p.principal_amount,
      interestRatePct: clampNonNegative(p.interest_rate_pct),
      tenureMonths: p.tenure_months,
      monthlyEmi: p.monthly_emi,
      paidInstallments: paid,
      remainingInstallments: remaining,
      nextEmiDate: p.next_emi_date,
      status: p.status ?? (remaining === 0 ? "CLOSED" : "ACTIVE"),
    })
    .where(and(eq(loansEmis.id, validId), eq(loansEmis.userEmail, userEmail)))
    .returning({ id: loansEmis.id });

  if (updated.length === 0) throw new Error("Loan not found");
  revalidateAll();
  return { ok: true };
}

export async function payLoanInstallmentAction(
  loanId: string,
  sourceAccountId = ""
) {
  const userEmail = await requireUserEmail();
  const validLoanId = idSchema.parse(loanId);
  const validSourceId = optionalIdSchema.parse(sourceAccountId);
  const now = new Date().toISOString();

  const [loanRows, lookup] = await Promise.all([
    db
      .select()
      .from(loansEmis)
      .where(
        and(eq(loansEmis.id, validLoanId), eq(loansEmis.userEmail, userEmail))
      ),
    validSourceId
      ? fetchAccountLookup(userEmail)
      : Promise.resolve({ cards: new Map(), accounts: new Map() }),
  ]);

  const loan = loanRows[0];
  if (!loan) throw new Error("Loan not found");

  const nextPaid = Math.min(loan.tenureMonths, loan.paidInstallments + 1);
  const nextRemaining = Math.max(0, loan.tenureMonths - nextPaid);
  const nextDate = advanceDateByCycle(
    loan.nextEmiDate || todayISO(),
    "MONTHLY"
  );

  const ops: Promise<unknown>[] = [
    db
      .update(loansEmis)
      .set({
        paidInstallments: nextPaid,
        remainingInstallments: nextRemaining,
        nextEmiDate: nextDate,
        status: nextRemaining === 0 ? "CLOSED" : "ACTIVE",
      })
      .where(
        and(eq(loansEmis.id, loan.id), eq(loansEmis.userEmail, userEmail))
      ),
  ];

  if (validSourceId) {
    const acc = lookup.accounts.get(validSourceId);
    const card = lookup.cards.get(validSourceId);
    if (!acc && !card) throw new Error("Source account or card not found");

    let mode: PaymentMode = "BANK_TRANSFER";
    let accountLabel = "";

    if (acc) {
      ops.push(
        buildDebitDeltaUpdate(
          userEmail,
          acc.id,
          -loan.monthlyEmi,
          0,
          loan.monthlyEmi,
          now
        )
      );
      accountLabel = `${acc.accountName} (••${acc.last4})`;
    } else if (card) {
      ops.push(buildCardDeltaUpdate(userEmail, card.id, loan.monthlyEmi, now));
      mode = "CREDIT_CARD";
      accountLabel = `${card.cardName} (••${card.last4})`;
    }

    if (accountLabel) {
      ops.push(
        db.insert(transactions).values({
          id: generateId("TX"),
          userEmail,
          date: todayISO(),
          type: "EXPENSE",
          category: "Loan EMI",
          amount: loan.monthlyEmi,
          baseRentAmount: 0,
          platformFee: 0,
          bankFeeGst: 0,
          paymentMode: mode,
          accountId: validSourceId,
          accountName: accountLabel,
          tags: "emi",
          notes: `${loan.loanName} (${nextPaid}/${loan.tenureMonths})`,
          createdAt: now,
          toAccountId: "",
          toAccountName: "",
        })
      );
    }
  }

  await Promise.all(ops);
  revalidateAll();
  return { ok: true };
}

const debtSchema = z.object({
  person_name: shortTextSchema,
  direction: z.enum(["LENT", "BORROWED"]),
  total_amount: z.coerce.number().finite().positive(),
  settled_amount: z.coerce.number().finite().nonnegative().default(0),
  due_date: optionalIsoDateSchema,
  notes: optionalTextSchema,
});

export async function addDebtAction(input: z.input<typeof debtSchema>) {
  const userEmail = await requireUserEmail();
  const p = debtSchema.parse(input);
  const id = generateId("DEBT");
  const settled = Math.min(p.total_amount, clampNonNegative(p.settled_amount));
  const remaining = Math.max(0, p.total_amount - settled);
  const status = remaining === 0 ? "SETTLED" : settled > 0 ? "PARTIAL" : "OPEN";

  await db.insert(debts).values({
    id,
    userEmail,
    personName: p.person_name,
    direction: p.direction,
    totalAmount: p.total_amount,
    settledAmount: settled,
    remainingAmount: remaining,
    dueDate: p.due_date,
    status,
    notes: p.notes,
    updatedAt: new Date().toISOString(),
  });

  revalidateAll();
  return { ok: true, id };
}

export async function updateDebtAction(
  id: string,
  input: z.input<typeof debtSchema>
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const p = debtSchema.parse(input);
  const settled = Math.min(p.total_amount, clampNonNegative(p.settled_amount));
  const remaining = Math.max(0, p.total_amount - settled);
  const status = remaining === 0 ? "SETTLED" : settled > 0 ? "PARTIAL" : "OPEN";

  const updated = await db
    .update(debts)
    .set({
      personName: p.person_name,
      direction: p.direction,
      totalAmount: p.total_amount,
      settledAmount: settled,
      remainingAmount: remaining,
      dueDate: p.due_date,
      status,
      notes: p.notes,
      updatedAt: new Date().toISOString(),
    })
    .where(and(eq(debts.id, validId), eq(debts.userEmail, userEmail)))
    .returning({ id: debts.id });

  if (updated.length === 0) throw new Error("Debt record not found");
  revalidateAll();
  return { ok: true };
}

export async function settleDebtAction(
  debtId: string,
  amountPaid: number,
  accountId = ""
) {
  const userEmail = await requireUserEmail();
  const validDebtId = idSchema.parse(debtId);
  const validAccountId = optionalIdSchema.parse(accountId);
  const paid = positiveAmountSchema.parse(amountPaid);
  const now = new Date().toISOString();

  const [debtRows, accRows] = await Promise.all([
    db
      .select()
      .from(debts)
      .where(and(eq(debts.id, validDebtId), eq(debts.userEmail, userEmail))),
    validAccountId
      ? db
          .select({
            id: debitAccounts.id,
            accountName: debitAccounts.accountName,
            last4: debitAccounts.last4,
          })
          .from(debitAccounts)
          .where(
            and(
              eq(debitAccounts.id, validAccountId),
              eq(debitAccounts.userEmail, userEmail)
            )
          )
      : Promise.resolve([]),
  ]);

  const debt = debtRows[0];
  if (!debt) throw new Error("Debt record not found");

  const actualApplied = Math.min(debt.remainingAmount, paid);
  const settled = Math.min(
    debt.totalAmount,
    debt.settledAmount + actualApplied
  );
  const remaining = Math.max(0, debt.totalAmount - settled);
  const status = remaining === 0 ? "SETTLED" : settled > 0 ? "PARTIAL" : "OPEN";

  const ops: Promise<unknown>[] = [
    db
      .update(debts)
      .set({
        settledAmount: settled,
        remainingAmount: remaining,
        status,
        updatedAt: now,
      })
      .where(and(eq(debts.id, debt.id), eq(debts.userEmail, userEmail))),
  ];

  if (validAccountId && actualApplied > 0) {
    const acc = accRows[0];
    if (!acc) throw new Error("Bank account not found");
    const isReceiving = debt.direction === "LENT";
    ops.push(
      buildDebitDeltaUpdate(
        userEmail,
        acc.id,
        isReceiving ? actualApplied : -actualApplied,
        isReceiving ? actualApplied : 0,
        isReceiving ? 0 : actualApplied,
        now
      ),
      db.insert(transactions).values({
        id: generateId("TX"),
        userEmail,
        date: todayISO(),
        type: isReceiving ? "INCOME" : "EXPENSE",
        category: "Debt Settlement",
        amount: actualApplied,
        baseRentAmount: 0,
        platformFee: 0,
        bankFeeGst: 0,
        paymentMode: "BANK_TRANSFER",
        accountId: acc.id,
        accountName: `${acc.accountName} (••${acc.last4})`,
        tags: "debt-settlement",
        notes: `${isReceiving ? "Received from" : "Repaid"} ${debt.personName}`,
        createdAt: now,
        toAccountId: "",
        toAccountName: "",
      })
    );
  }

  await Promise.all(ops);
  revalidateAll();
  return { ok: true };
}

const subscriptionSchema = z.object({
  service_name: shortTextSchema,
  category: shortTextSchema,
  amount: z.coerce.number().finite().positive(),
  billing_cycle: z.enum(["MONTHLY", "YEARLY", "QUARTERLY"]),
  payment_mode: paymentModeEnum,
  account_id: optionalIdSchema,
  next_renewal_date: isoDateSchema,
  auto_debit: z.boolean().default(true),
  status: z.enum(["ACTIVE", "PAUSED", "CANCELLED"]).default("ACTIVE"),
});

export async function addSubscriptionAction(
  input: z.input<typeof subscriptionSchema>
) {
  const userEmail = await requireUserEmail();
  const p = subscriptionSchema.parse(input);
  const id = generateId("SUB");

  await db.insert(subscriptions).values({
    id,
    userEmail,
    serviceName: p.service_name,
    category: p.category,
    amount: p.amount,
    billingCycle: p.billing_cycle,
    paymentMode: p.payment_mode,
    accountId: p.account_id,
    nextRenewalDate: p.next_renewal_date,
    autoDebit: p.auto_debit,
    status: p.status,
  });

  revalidateAll();
  return { ok: true, id };
}

export async function updateSubscriptionAction(
  id: string,
  input: z.input<typeof subscriptionSchema>
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const p = subscriptionSchema.parse(input);

  const updated = await db
    .update(subscriptions)
    .set({
      serviceName: p.service_name,
      category: p.category,
      amount: p.amount,
      billingCycle: p.billing_cycle,
      paymentMode: p.payment_mode,
      accountId: p.account_id,
      nextRenewalDate: p.next_renewal_date,
      autoDebit: p.auto_debit,
      status: p.status,
    })
    .where(
      and(eq(subscriptions.id, validId), eq(subscriptions.userEmail, userEmail))
    )
    .returning({ id: subscriptions.id });

  if (updated.length === 0) throw new Error("Subscription not found");
  revalidateAll();
  return { ok: true };
}

export async function renewSubscriptionAction(id: string) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const now = new Date().toISOString();

  const [subRows, lookup] = await Promise.all([
    db
      .select()
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.id, validId),
          eq(subscriptions.userEmail, userEmail)
        )
      ),
    fetchAccountLookup(userEmail),
  ]);

  const sub = subRows[0];
  if (!sub) throw new Error("Subscription not found");

  const nextRenewal = advanceDateByCycle(
    sub.nextRenewalDate || todayISO(),
    sub.billingCycle as "MONTHLY" | "YEARLY" | "QUARTERLY"
  );

  const label = resolveAccountLabel(
    lookup,
    sub.accountId,
    sub.paymentMode === "CREDIT_CARD"
  );

  const balanceOps = buildBalanceEffectPromises(
    userEmail,
    lookup,
    {
      type: "EXPENSE",
      amount: sub.amount,
      paymentMode: sub.paymentMode as PaymentMode,
      accountId: sub.accountId,
    },
    1,
    now
  );

  await Promise.all([
    db
      .update(subscriptions)
      .set({ nextRenewalDate: nextRenewal })
      .where(
        and(
          eq(subscriptions.id, sub.id),
          eq(subscriptions.userEmail, userEmail)
        )
      ),
    db.insert(transactions).values({
      id: generateId("TX"),
      userEmail,
      date: todayISO(),
      type: "EXPENSE",
      category: sub.category || "Subscription",
      amount: sub.amount,
      baseRentAmount: 0,
      platformFee: 0,
      bankFeeGst: 0,
      paymentMode: sub.paymentMode,
      accountId: sub.accountId,
      accountName: label,
      tags: "subscription",
      notes: `${sub.serviceName} (${sub.billingCycle} renewal)`,
      createdAt: now,
      toAccountId: "",
      toAccountName: "",
    }),
    ...balanceOps,
  ]);

  revalidateAll();
  return { ok: true };
}

const rewardSchema = z.object({
  date: isoDateSchema,
  reward_type: z.enum(["CASHBACK", "REWARD_POINTS", "GIFT_CARD"]),
  source_brand: shortTextSchema,
  transaction_id: optionalIdSchema,
  card_id: optionalIdSchema,
  gross_spend: z.coerce.number().finite().nonnegative().default(0),
  reward_value: z.coerce.number().finite().positive(),
  gift_card_balance: z.coerce.number().finite().nonnegative().default(0),
  expiry_date: optionalIsoDateSchema,
  status: z.enum(["ACTIVE", "REDEEMED", "EXPIRED"]).default("ACTIVE"),
  notes: optionalTextSchema,
});

export async function addRewardAction(input: z.input<typeof rewardSchema>) {
  const userEmail = await requireUserEmail();
  const p = rewardSchema.parse(input);
  const id = generateId("RWD");
  const netEffective = Math.max(0, p.gross_spend - p.reward_value);

  await db.insert(rewardsCashback).values({
    id,
    userEmail,
    date: p.date,
    rewardType: p.reward_type,
    sourceBrand: p.source_brand,
    transactionId: p.transaction_id,
    cardId: p.card_id,
    grossSpend: clampNonNegative(p.gross_spend),
    rewardValue: p.reward_value,
    netEffectiveSpend: netEffective,
    giftCardBalance:
      p.reward_type === "GIFT_CARD"
        ? clampNonNegative(p.gift_card_balance || p.reward_value)
        : 0,
    expiryDate: p.expiry_date,
    status: p.status,
    notes: p.notes,
  });

  revalidateAll();
  return { ok: true, id };
}

export async function updateRewardAction(
  id: string,
  input: z.input<typeof rewardSchema>
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const p = rewardSchema.parse(input);
  const netEffective = Math.max(0, p.gross_spend - p.reward_value);

  const updated = await db
    .update(rewardsCashback)
    .set({
      date: p.date,
      rewardType: p.reward_type,
      sourceBrand: p.source_brand,
      transactionId: p.transaction_id,
      cardId: p.card_id,
      grossSpend: clampNonNegative(p.gross_spend),
      rewardValue: p.reward_value,
      netEffectiveSpend: netEffective,
      giftCardBalance:
        p.reward_type === "GIFT_CARD"
          ? clampNonNegative(p.gift_card_balance)
          : 0,
      expiryDate: p.expiry_date,
      status: p.status,
      notes: p.notes,
    })
    .where(
      and(
        eq(rewardsCashback.id, validId),
        eq(rewardsCashback.userEmail, userEmail)
      )
    )
    .returning({ id: rewardsCashback.id });

  if (updated.length === 0) throw new Error("Reward record not found");
  revalidateAll();
  return { ok: true };
}

export async function redeemGiftCardAction(id: string, spendAmount: number) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const spend = positiveAmountSchema.parse(spendAmount);

  const rows = await db
    .select()
    .from(rewardsCashback)
    .where(
      and(
        eq(rewardsCashback.id, validId),
        eq(rewardsCashback.userEmail, userEmail)
      )
    );
  const reward = rows[0];
  if (!reward) throw new Error("Reward record not found");
  if (reward.rewardType !== "GIFT_CARD") {
    throw new Error("Only gift card rewards can be redeemed");
  }

  const nextBalance = Math.max(0, reward.giftCardBalance - spend);
  const nextStatus = nextBalance === 0 ? "REDEEMED" : reward.status;

  await db
    .update(rewardsCashback)
    .set({
      giftCardBalance: nextBalance,
      status: nextStatus,
    })
    .where(
      and(
        eq(rewardsCashback.id, reward.id),
        eq(rewardsCashback.userEmail, userEmail)
      )
    );

  revalidateAll();
  return { ok: true };
}

const budgetSchema = z.object({
  category: shortTextSchema,
  monthly_limit: z.coerce.number().finite().positive(),
});

export async function upsertBudgetAction(input: z.input<typeof budgetSchema>) {
  const userEmail = await requireUserEmail();
  const p = budgetSchema.parse(input);
  const trimmedCategory = p.category.trim();
  const now = new Date().toISOString();

  const existingRows = await db
    .select()
    .from(budgets)
    .where(eq(budgets.userEmail, userEmail));
  const existing = existingRows.find(
    (b) => b.category.toLowerCase() === trimmedCategory.toLowerCase()
  );

  if (existing) {
    await db
      .update(budgets)
      .set({
        category: trimmedCategory,
        monthlyLimit: p.monthly_limit,
        updatedAt: now,
      })
      .where(
        and(eq(budgets.id, existing.id), eq(budgets.userEmail, userEmail))
      );
    revalidateAll();
    return { ok: true, id: existing.id };
  }

  const id = generateId("BDG");
  await db.insert(budgets).values({
    id,
    userEmail,
    category: trimmedCategory,
    monthlyLimit: p.monthly_limit,
    updatedAt: now,
  });
  revalidateAll();
  return { ok: true, id };
}

export async function deleteRecordAction(tabName: string, id: string) {
  const userEmail = await requireUserEmail();
  const validTab = recordTableEnum.parse(tabName);
  const validId = idSchema.parse(id);
  const now = new Date().toISOString();

  switch (validTab) {
    case RECORD_TABLES.TRANSACTIONS: {
      const txRows = await db
        .select()
        .from(transactions)
        .where(
          and(
            eq(transactions.id, validId),
            eq(transactions.userEmail, userEmail)
          )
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
      break;
    }
    case RECORD_TABLES.CREDIT_CARDS:
      await db
        .delete(creditCards)
        .where(
          and(eq(creditCards.id, validId), eq(creditCards.userEmail, userEmail))
        );
      break;
    case RECORD_TABLES.DEBIT_ACCOUNTS:
      await db
        .delete(debitAccounts)
        .where(
          and(
            eq(debitAccounts.id, validId),
            eq(debitAccounts.userEmail, userEmail)
          )
        );
      break;
    case RECORD_TABLES.LOANS_EMIS:
      await db
        .delete(loansEmis)
        .where(
          and(eq(loansEmis.id, validId), eq(loansEmis.userEmail, userEmail))
        );
      break;
    case RECORD_TABLES.DEBTS:
      await db
        .delete(debts)
        .where(and(eq(debts.id, validId), eq(debts.userEmail, userEmail)));
      break;
    case RECORD_TABLES.SUBSCRIPTIONS:
      await db
        .delete(subscriptions)
        .where(
          and(
            eq(subscriptions.id, validId),
            eq(subscriptions.userEmail, userEmail)
          )
        );
      break;
    case RECORD_TABLES.REWARDS_CASHBACK:
      await db
        .delete(rewardsCashback)
        .where(
          and(
            eq(rewardsCashback.id, validId),
            eq(rewardsCashback.userEmail, userEmail)
          )
        );
      break;
    case RECORD_TABLES.BUDGETS:
      await db
        .delete(budgets)
        .where(and(eq(budgets.id, validId), eq(budgets.userEmail, userEmail)));
      break;
  }

  revalidateAll();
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

  revalidateAll();
  return { ok: true };
}

const categoryTypeEnum = z.enum(["EXPENSE", "INCOME", "TRANSFER"]);
const categoryNameSchema = z.string().trim().min(1).max(60);

export async function addCategoryAction(input: {
  type: CategoryMasterType;
  name: string;
}): Promise<{ ok: true; category: CategoryItem }> {
  const userEmail = await requireUserEmail();
  const p = z
    .object({
      type: categoryTypeEnum,
      name: categoryNameSchema,
    })
    .parse(input);

  const existingList = await getCategoriesData();
  const duplicate = existingList.find(
    (c) =>
      c.type === p.type && c.name.toLowerCase() === p.name.trim().toLowerCase()
  );
  if (duplicate) {
    throw new Error(
      `"${duplicate.name}" already exists in ${p.type.toLowerCase()} categories.`
    );
  }

  const now = new Date().toISOString();
  const id = generateId("cat");
  await db.insert(categories).values({
    id,
    userEmail,
    type: p.type,
    name: p.name.trim(),
    isDefault: false,
    createdAt: now,
  });

  revalidateAll();
  return {
    ok: true,
    category: {
      id,
      type: p.type,
      name: p.name.trim(),
      is_default: false,
      created_at: now,
    },
  };
}

export async function updateCategoryAction(
  id: string,
  input: { name: string }
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const p = z.object({ name: categoryNameSchema }).parse(input);
  const nextName = p.name.trim();

  const existingList = await getCategoriesData();
  const target = existingList.find((c) => c.id === validId);
  if (!target) {
    throw new Error("Category not found.");
  }

  const duplicate = existingList.find(
    (c) =>
      c.id !== validId &&
      c.type === target.type &&
      c.name.toLowerCase() === nextName.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`"${duplicate.name}" already exists in this group.`);
  }

  await db
    .update(categories)
    .set({ name: nextName })
    .where(
      and(eq(categories.id, validId), eq(categories.userEmail, userEmail))
    );

  if (target.name !== nextName) {
    await Promise.all([
      db
        .update(transactions)
        .set({ category: nextName })
        .where(
          and(
            eq(transactions.userEmail, userEmail),
            eq(transactions.category, target.name)
          )
        ),
      db
        .update(budgets)
        .set({ category: nextName, updatedAt: new Date().toISOString() })
        .where(
          and(
            eq(budgets.userEmail, userEmail),
            eq(budgets.category, target.name)
          )
        ),
      db
        .update(subscriptions)
        .set({ category: nextName })
        .where(
          and(
            eq(subscriptions.userEmail, userEmail),
            eq(subscriptions.category, target.name)
          )
        ),
    ]);
  }

  revalidateAll();
  return { ok: true };
}

export async function deleteCategoryAction(id: string) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);

  await db
    .delete(categories)
    .where(
      and(eq(categories.id, validId), eq(categories.userEmail, userEmail))
    );

  revalidateAll();
  return { ok: true };
}

export async function refreshDataAction() {
  await requireUserEmail();
  revalidateAll();
  return { ok: true };
}
