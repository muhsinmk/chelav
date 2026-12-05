"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { advanceDateByCycle } from "@/lib/finance-logic";
import {
  appendSheetRow,
  appendSheetRows,
  deleteSheetRowById,
  getFinanceSnapshot,
  invalidateFinanceCache,
  SHEET_TABS,
  updateSheetRowById,
} from "@/lib/sheets";
import { generateId, todayISO } from "@/lib/utils";
import type {
  CreditCard,
  DebitAccount,
  FinanceSnapshot,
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

const sheetTabEnum = z.enum([
  SHEET_TABS.TRANSACTIONS,
  SHEET_TABS.CREDIT_CARDS,
  SHEET_TABS.DEBIT_ACCOUNTS,
  SHEET_TABS.LOANS_EMIS,
  SHEET_TABS.DEBTS,
  SHEET_TABS.SUBSCRIPTIONS,
  SHEET_TABS.REWARDS_CASHBACK,
  SHEET_TABS.BUDGETS,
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

function serializeCardRow(
  card: CreditCard,
  usedAmount: number,
  updatedAt = new Date().toISOString()
) {
  const safeUsed = Math.max(0, usedAmount);
  const avail = Math.max(0, card.credit_limit - safeUsed);
  return [
    card.id,
    card.card_name,
    card.issuer,
    card.last4,
    card.credit_limit,
    safeUsed,
    avail,
    card.statement_date,
    card.due_date,
    card.reward_rate_pct,
    card.status,
    updatedAt,
    card.logo_key ?? "",
    Boolean(card.is_primary),
    card.card_network ?? "",
  ];
}

function serializeDebitAccountRow(
  acc: DebitAccount,
  currentBalance: number,
  totalInflow: number,
  totalOutflow: number,
  updatedAt = new Date().toISOString()
) {
  return [
    acc.id,
    acc.account_name,
    acc.bank_name,
    acc.account_type,
    acc.last4,
    currentBalance,
    Math.max(0, totalInflow),
    Math.max(0, totalOutflow),
    updatedAt,
    acc.logo_key ?? "",
    Boolean(acc.is_primary),
  ];
}

async function adjustCreditCardUsed(
  card: CreditCard,
  deltaUsed: number
): Promise<void> {
  const nextUsed = Math.max(0, card.used_amount + deltaUsed);
  await updateSheetRowById(
    SHEET_TABS.CREDIT_CARDS,
    card.id,
    serializeCardRow(card, nextUsed)
  );
}

async function adjustDebitAccount(
  acc: DebitAccount,
  deltaBalance: number,
  deltaInflow: number,
  deltaOutflow: number
): Promise<void> {
  await updateSheetRowById(
    SHEET_TABS.DEBIT_ACCOUNTS,
    acc.id,
    serializeDebitAccountRow(
      acc,
      acc.current_balance + deltaBalance,
      acc.total_inflow + deltaInflow,
      acc.total_outflow + deltaOutflow
    )
  );
}

function resolveAccountLabel(
  snapshot: FinanceSnapshot,
  accountId: string,
  preferCard: boolean
): string {
  if (!accountId) return "";
  if (preferCard) {
    const card = snapshot.creditCards.find((c) => c.id === accountId);
    if (card) return `${card.card_name} (••${card.last4})`;
  }
  const acc = snapshot.debitAccounts.find((a) => a.id === accountId);
  if (acc) return `${acc.account_name} (••${acc.last4})`;
  const card = snapshot.creditCards.find((c) => c.id === accountId);
  return card ? `${card.card_name} (••${card.last4})` : "";
}

async function applyTransactionBalanceEffect(
  snapshot: FinanceSnapshot,
  tx: {
    type: TransactionType;
    amount: number;
    payment_mode: PaymentMode;
    account_id: string;
    to_account_id?: string;
  },
  direction: 1 | -1
): Promise<void> {
  const amt = tx.amount * direction;

  if (tx.type === "TRANSFER") {
    if (tx.account_id) {
      const srcAcc = snapshot.debitAccounts.find((a) => a.id === tx.account_id);
      if (srcAcc) {
        await adjustDebitAccount(srcAcc, -amt, 0, amt);
      } else {
        const srcCard = snapshot.creditCards.find(
          (c) => c.id === tx.account_id
        );
        if (srcCard) await adjustCreditCardUsed(srcCard, amt);
      }
    }
    if (tx.to_account_id) {
      const destAcc = snapshot.debitAccounts.find(
        (a) => a.id === tx.to_account_id
      );
      if (destAcc) {
        await adjustDebitAccount(destAcc, amt, amt, 0);
      } else {
        const destCard = snapshot.creditCards.find(
          (c) => c.id === tx.to_account_id
        );
        if (destCard) await adjustCreditCardUsed(destCard, -amt);
      }
    }
    return;
  }

  if (!tx.account_id) return;

  if (tx.payment_mode === "CREDIT_CARD") {
    const card = snapshot.creditCards.find((c) => c.id === tx.account_id);
    if (card) {
      const deltaUsed = tx.type === "INCOME" ? -amt : amt;
      await adjustCreditCardUsed(card, deltaUsed);
    }
    return;
  }

  const acc = snapshot.debitAccounts.find((a) => a.id === tx.account_id);
  if (acc) {
    const isInflow = tx.type === "INCOME";
    await adjustDebitAccount(
      acc,
      isInflow ? amt : -amt,
      isInflow ? amt : 0,
      isInflow ? 0 : amt
    );
  }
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

function buildTransactionRowValues(
  id: string,
  parsed: z.infer<typeof transactionSchema>,
  snapshot: FinanceSnapshot,
  createdAt: string
) {
  const totalAmount =
    parsed.type === "RENT"
      ? parsed.base_rent_amount + parsed.platform_fee + parsed.bank_fee_gst
      : parsed.amount;

  const srcLabel =
    resolveAccountLabel(
      snapshot,
      parsed.account_id,
      parsed.payment_mode === "CREDIT_CARD"
    ) || parsed.account_name;

  const destLabel =
    parsed.type === "TRANSFER"
      ? resolveAccountLabel(snapshot, parsed.to_account_id, false) ||
        parsed.to_account_name
      : "";

  const displayAccountName =
    parsed.type === "TRANSFER" && srcLabel && destLabel
      ? `${srcLabel} → ${destLabel}`
      : srcLabel;

  return {
    totalAmount,
    row: [
      id,
      parsed.date,
      parsed.type,
      parsed.type === "RENT"
        ? "Rent"
        : parsed.type === "TRANSFER"
          ? parsed.category || "Transfer"
          : parsed.category,
      totalAmount,
      parsed.type === "RENT" ? parsed.base_rent_amount : 0,
      parsed.type === "RENT" ? parsed.platform_fee : 0,
      parsed.type === "RENT" ? parsed.bank_fee_gst : 0,
      parsed.payment_mode,
      parsed.account_id,
      displayAccountName,
      parsed.tags,
      parsed.notes,
      createdAt,
      parsed.type === "TRANSFER" ? parsed.to_account_id : "",
      destLabel,
    ],
  };
}

export async function addTransactionAction(
  input: z.input<typeof transactionSchema>
) {
  await requireAuth();
  const parsed = transactionSchema.parse(input);
  if (
    parsed.type === "TRANSFER" &&
    parsed.account_id &&
    parsed.to_account_id &&
    parsed.account_id === parsed.to_account_id
  ) {
    throw new Error("Source and destination accounts cannot be the same.");
  }

  const snapshot = await getFinanceSnapshot();
  const id = generateId("TX");
  const { totalAmount, row } = buildTransactionRowValues(
    id,
    parsed,
    snapshot,
    new Date().toISOString()
  );

  await applyTransactionBalanceEffect(
    snapshot,
    {
      type: parsed.type,
      amount: totalAmount,
      payment_mode: parsed.payment_mode,
      account_id: parsed.account_id,
      to_account_id: parsed.to_account_id,
    },
    1
  );

  await appendSheetRow(SHEET_TABS.TRANSACTIONS, row);
  revalidateAll();
  return { ok: true, id };
}

export async function updateTransactionAction(
  id: string,
  input: z.input<typeof transactionSchema>
) {
  await requireAuth();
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

  const before = await getFinanceSnapshot();
  const existing = before.transactions.find((t) => t.id === validId);
  if (!existing) throw new Error("Transaction not found");

  await applyTransactionBalanceEffect(before, existing, -1);

  const afterReversal = await getFinanceSnapshot(true);
  const { totalAmount, row } = buildTransactionRowValues(
    validId,
    parsed,
    afterReversal,
    existing.created_at || new Date().toISOString()
  );

  await applyTransactionBalanceEffect(
    afterReversal,
    {
      type: parsed.type,
      amount: totalAmount,
      payment_mode: parsed.payment_mode,
      account_id: parsed.account_id,
      to_account_id: parsed.to_account_id,
    },
    1
  );

  await updateSheetRowById(SHEET_TABS.TRANSACTIONS, validId, row);
  revalidateAll();
  return { ok: true };
}

export async function importTransactionsAction(
  rowsInput: z.input<typeof transactionSchema>[]
) {
  await requireAuth();
  const parsedRows = z
    .array(transactionSchema)
    .min(1)
    .max(500)
    .parse(rowsInput);
  const snapshot = await getFinanceSnapshot();
  const now = new Date().toISOString();

  const sheetRows = parsedRows.map((parsed) => {
    const id = generateId("TX");
    return buildTransactionRowValues(id, parsed, snapshot, now).row;
  });

  await appendSheetRows(SHEET_TABS.TRANSACTIONS, sheetRows);
  revalidateAll();
  return { ok: true, importedCount: sheetRows.length };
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

async function clearOtherPrimaryCards(
  creditCards: CreditCard[],
  excludeId?: string
): Promise<void> {
  for (const card of creditCards) {
    if (card.id !== excludeId && card.is_primary) {
      await updateSheetRowById(
        SHEET_TABS.CREDIT_CARDS,
        card.id,
        serializeCardRow(
          { ...card, is_primary: false },
          card.used_amount,
          card.updated_at || new Date().toISOString()
        )
      );
    }
  }
}

export async function addCreditCardAction(input: z.input<typeof cardSchema>) {
  await requireAuth();
  const p = cardSchema.parse(input);
  const id = generateId("CC");
  const avail = Math.max(0, p.credit_limit - p.used_amount);

  if (p.is_primary) {
    const snapshot = await getFinanceSnapshot();
    await clearOtherPrimaryCards(snapshot.creditCards);
  }

  await appendSheetRow(SHEET_TABS.CREDIT_CARDS, [
    id,
    p.card_name,
    p.issuer,
    p.last4,
    p.credit_limit,
    p.used_amount,
    avail,
    p.statement_date,
    p.due_date,
    p.reward_rate_pct,
    p.status,
    new Date().toISOString(),
    p.logo_key,
    p.is_primary,
    p.card_network,
  ]);
  revalidateAll();
  return { ok: true, id };
}

export async function updateCreditCardAction(
  id: string,
  input: z.input<typeof cardSchema>
) {
  await requireAuth();
  const validId = idSchema.parse(id);
  const p = cardSchema.parse(input);
  const snapshot = await getFinanceSnapshot();
  if (!snapshot.creditCards.some((c) => c.id === validId)) {
    throw new Error("Credit card not found");
  }
  const avail = Math.max(0, p.credit_limit - p.used_amount);

  if (p.is_primary) {
    await clearOtherPrimaryCards(snapshot.creditCards, validId);
  }

  await updateSheetRowById(SHEET_TABS.CREDIT_CARDS, validId, [
    validId,
    p.card_name,
    p.issuer,
    p.last4,
    p.credit_limit,
    p.used_amount,
    avail,
    p.statement_date,
    p.due_date,
    p.reward_rate_pct,
    p.status,
    new Date().toISOString(),
    p.logo_key,
    p.is_primary,
    p.card_network,
  ]);
  revalidateAll();
  return { ok: true };
}

export async function setPrimaryCreditCardAction(id: string, isPrimary = true) {
  await requireAuth();
  const validId = idSchema.parse(id);
  const nextPrimary = z.boolean().parse(isPrimary);
  const snapshot = await getFinanceSnapshot();
  const target = snapshot.creditCards.find((c) => c.id === validId);
  if (!target) throw new Error("Credit card not found");

  if (nextPrimary) {
    await clearOtherPrimaryCards(snapshot.creditCards, validId);
  }

  await updateSheetRowById(
    SHEET_TABS.CREDIT_CARDS,
    validId,
    serializeCardRow({ ...target, is_primary: nextPrimary }, target.used_amount)
  );
  revalidateAll();
  return { ok: true };
}

export async function recordCardBillPaymentAction(
  cardId: string,
  paymentAmount: number,
  sourceAccountId = ""
) {
  await requireAuth();
  const validCardId = idSchema.parse(cardId);
  const validSourceId = optionalIdSchema.parse(sourceAccountId);
  const amount = positiveAmountSchema.parse(paymentAmount);
  const snapshot = await getFinanceSnapshot();
  const card = snapshot.creditCards.find((c) => c.id === validCardId);
  if (!card) throw new Error("Credit card not found");

  await adjustCreditCardUsed(card, -amount);

  if (validSourceId) {
    const acc = snapshot.debitAccounts.find((a) => a.id === validSourceId);
    if (!acc) throw new Error("Source bank account not found");

    await adjustDebitAccount(acc, -amount, 0, amount);
    const txId = generateId("TX");
    await appendSheetRow(SHEET_TABS.TRANSACTIONS, [
      txId,
      todayISO(),
      "TRANSFER",
      "Credit Card Bill Payment",
      amount,
      0,
      0,
      0,
      "BANK_TRANSFER",
      acc.id,
      `${acc.account_name} (••${acc.last4}) → ${card.card_name} (••${card.last4})`,
      "card-bill",
      `Bill payment for ${card.card_name}`,
      new Date().toISOString(),
      card.id,
      `${card.card_name} (••${card.last4})`,
    ]);
  }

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
  current_balance: z.coerce.number().finite().default(0),
  logo_key: logoKeySchema,
  is_primary: z.boolean().optional().default(false),
});

async function clearOtherPrimaryAccounts(
  debitAccounts: DebitAccount[],
  excludeId?: string
): Promise<void> {
  for (const acc of debitAccounts) {
    if (acc.id !== excludeId && acc.is_primary) {
      await updateSheetRowById(
        SHEET_TABS.DEBIT_ACCOUNTS,
        acc.id,
        serializeDebitAccountRow(
          { ...acc, is_primary: false },
          acc.current_balance,
          acc.total_inflow,
          acc.total_outflow,
          acc.updated_at || new Date().toISOString()
        )
      );
    }
  }
}

export async function addDebitAccountAction(
  input: z.input<typeof debitAccountSchema>
) {
  await requireAuth();
  const p = debitAccountSchema.parse(input);
  const id = generateId("ACC");

  if (p.is_primary) {
    const snapshot = await getFinanceSnapshot();
    await clearOtherPrimaryAccounts(snapshot.debitAccounts);
  }

  await appendSheetRow(SHEET_TABS.DEBIT_ACCOUNTS, [
    id,
    p.account_name,
    p.bank_name,
    p.account_type,
    p.last4,
    p.current_balance,
    p.current_balance > 0 ? p.current_balance : 0,
    0,
    new Date().toISOString(),
    p.logo_key,
    p.is_primary,
  ]);
  revalidateAll();
  return { ok: true, id };
}

export async function updateDebitAccountAction(
  id: string,
  input: z.input<typeof debitAccountSchema>
) {
  await requireAuth();
  const validId = idSchema.parse(id);
  const p = debitAccountSchema.parse(input);
  const snapshot = await getFinanceSnapshot();
  const existing = snapshot.debitAccounts.find((a) => a.id === validId);
  if (!existing) throw new Error("Debit account not found");

  if (p.is_primary) {
    await clearOtherPrimaryAccounts(snapshot.debitAccounts, validId);
  }

  await updateSheetRowById(
    SHEET_TABS.DEBIT_ACCOUNTS,
    validId,
    serializeDebitAccountRow(
      {
        ...existing,
        account_name: p.account_name,
        bank_name: p.bank_name,
        account_type: p.account_type,
        last4: p.last4,
        logo_key: p.logo_key,
        is_primary: p.is_primary,
      },
      p.current_balance,
      existing.total_inflow,
      existing.total_outflow
    )
  );
  revalidateAll();
  return { ok: true };
}

export async function setPrimaryDebitAccountAction(
  id: string,
  isPrimary = true
) {
  await requireAuth();
  const validId = idSchema.parse(id);
  const nextPrimary = z.boolean().parse(isPrimary);
  const snapshot = await getFinanceSnapshot();
  const target = snapshot.debitAccounts.find((a) => a.id === validId);
  if (!target) throw new Error("Debit account not found");

  if (nextPrimary) {
    await clearOtherPrimaryAccounts(snapshot.debitAccounts, validId);
  }

  await updateSheetRowById(
    SHEET_TABS.DEBIT_ACCOUNTS,
    validId,
    serializeDebitAccountRow(
      { ...target, is_primary: nextPrimary },
      target.current_balance,
      target.total_inflow,
      target.total_outflow
    )
  );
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
  await requireAuth();
  const p = loanSchema.parse(input);
  const id = generateId("LOAN");
  const remaining = Math.max(0, p.tenure_months - p.paid_installments);

  await appendSheetRow(SHEET_TABS.LOANS_EMIS, [
    id,
    p.loan_name,
    p.lender,
    p.loan_type,
    p.linked_card_id,
    p.principal_amount,
    p.interest_rate_pct,
    p.tenure_months,
    p.monthly_emi,
    p.paid_installments,
    remaining,
    p.next_emi_date,
    p.status ?? (remaining === 0 ? "CLOSED" : "ACTIVE"),
  ]);
  revalidateAll();
  return { ok: true, id };
}

export async function updateLoanEmiAction(
  id: string,
  input: z.input<typeof loanSchema>
) {
  await requireAuth();
  const validId = idSchema.parse(id);
  const p = loanSchema.parse(input);
  const snapshot = await getFinanceSnapshot();
  if (!snapshot.loans.some((l) => l.id === validId)) {
    throw new Error("Loan not found");
  }
  const remaining = Math.max(0, p.tenure_months - p.paid_installments);

  await updateSheetRowById(SHEET_TABS.LOANS_EMIS, validId, [
    validId,
    p.loan_name,
    p.lender,
    p.loan_type,
    p.linked_card_id,
    p.principal_amount,
    p.interest_rate_pct,
    p.tenure_months,
    p.monthly_emi,
    p.paid_installments,
    remaining,
    p.next_emi_date,
    p.status ?? (remaining === 0 ? "CLOSED" : "ACTIVE"),
  ]);
  revalidateAll();
  return { ok: true };
}

export async function payLoanInstallmentAction(
  loanId: string,
  sourceAccountId = ""
) {
  await requireAuth();
  const validLoanId = idSchema.parse(loanId);
  const validSourceId = optionalIdSchema.parse(sourceAccountId);
  const snapshot = await getFinanceSnapshot();
  const loan = snapshot.loans.find((l) => l.id === validLoanId);
  if (!loan) throw new Error("Loan not found");

  const nextPaid = Math.min(loan.tenure_months, loan.paid_installments + 1);
  const nextRemaining = Math.max(0, loan.tenure_months - nextPaid);
  const nextDate = advanceDateByCycle(
    loan.next_emi_date || todayISO(),
    "MONTHLY"
  );

  await updateSheetRowById(SHEET_TABS.LOANS_EMIS, loan.id, [
    loan.id,
    loan.loan_name,
    loan.lender,
    loan.loan_type,
    loan.linked_card_id,
    loan.principal_amount,
    loan.interest_rate_pct,
    loan.tenure_months,
    loan.monthly_emi,
    nextPaid,
    nextRemaining,
    nextDate,
    nextRemaining === 0 ? "CLOSED" : "ACTIVE",
  ]);

  if (validSourceId) {
    const acc = snapshot.debitAccounts.find((a) => a.id === validSourceId);
    const card = snapshot.creditCards.find((c) => c.id === validSourceId);
    if (!acc && !card) throw new Error("Source account or card not found");
    const txId = generateId("TX");
    let mode: PaymentMode = "BANK_TRANSFER";
    let accountLabel = "";

    if (acc) {
      await adjustDebitAccount(acc, -loan.monthly_emi, 0, loan.monthly_emi);
      accountLabel = `${acc.account_name} (••${acc.last4})`;
    } else if (card) {
      await adjustCreditCardUsed(card, loan.monthly_emi);
      mode = "CREDIT_CARD";
      accountLabel = `${card.card_name} (••${card.last4})`;
    }

    if (accountLabel) {
      await appendSheetRow(SHEET_TABS.TRANSACTIONS, [
        txId,
        todayISO(),
        "EXPENSE",
        "Loan EMI",
        loan.monthly_emi,
        0,
        0,
        0,
        mode,
        validSourceId,
        accountLabel,
        "emi",
        `${loan.loan_name} (${nextPaid}/${loan.tenure_months})`,
        new Date().toISOString(),
        "",
        "",
      ]);
    }
  }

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
  await requireAuth();
  const p = debtSchema.parse(input);
  const id = generateId("DEBT");
  const settled = Math.min(p.total_amount, p.settled_amount);
  const remaining = Math.max(0, p.total_amount - settled);
  const status = remaining === 0 ? "SETTLED" : settled > 0 ? "PARTIAL" : "OPEN";

  await appendSheetRow(SHEET_TABS.DEBTS, [
    id,
    p.person_name,
    p.direction,
    p.total_amount,
    settled,
    remaining,
    p.due_date,
    status,
    p.notes,
    new Date().toISOString(),
  ]);
  revalidateAll();
  return { ok: true, id };
}

export async function updateDebtAction(
  id: string,
  input: z.input<typeof debtSchema>
) {
  await requireAuth();
  const validId = idSchema.parse(id);
  const p = debtSchema.parse(input);
  const snapshot = await getFinanceSnapshot();
  if (!snapshot.debts.some((d) => d.id === validId)) {
    throw new Error("Debt record not found");
  }
  const settled = Math.min(p.total_amount, p.settled_amount);
  const remaining = Math.max(0, p.total_amount - settled);
  const status = remaining === 0 ? "SETTLED" : settled > 0 ? "PARTIAL" : "OPEN";

  await updateSheetRowById(SHEET_TABS.DEBTS, validId, [
    validId,
    p.person_name,
    p.direction,
    p.total_amount,
    settled,
    remaining,
    p.due_date,
    status,
    p.notes,
    new Date().toISOString(),
  ]);
  revalidateAll();
  return { ok: true };
}

export async function settleDebtAction(
  debtId: string,
  amountPaid: number,
  accountId = ""
) {
  await requireAuth();
  const validDebtId = idSchema.parse(debtId);
  const validAccountId = optionalIdSchema.parse(accountId);
  const paid = positiveAmountSchema.parse(amountPaid);
  const snapshot = await getFinanceSnapshot();
  const debt = snapshot.debts.find((d) => d.id === validDebtId);
  if (!debt) throw new Error("Debt record not found");

  const actualApplied = Math.min(debt.remaining_amount, paid);
  const settled = Math.min(
    debt.total_amount,
    debt.settled_amount + actualApplied
  );
  const remaining = Math.max(0, debt.total_amount - settled);
  const status = remaining === 0 ? "SETTLED" : settled > 0 ? "PARTIAL" : "OPEN";

  await updateSheetRowById(SHEET_TABS.DEBTS, debt.id, [
    debt.id,
    debt.person_name,
    debt.direction,
    debt.total_amount,
    settled,
    remaining,
    debt.due_date,
    status,
    debt.notes,
    new Date().toISOString(),
  ]);

  if (validAccountId && actualApplied > 0) {
    const acc = snapshot.debitAccounts.find((a) => a.id === validAccountId);
    if (!acc) throw new Error("Bank account not found");
    const isReceiving = debt.direction === "LENT";
    await adjustDebitAccount(
      acc,
      isReceiving ? actualApplied : -actualApplied,
      isReceiving ? actualApplied : 0,
      isReceiving ? 0 : actualApplied
    );
    await appendSheetRow(SHEET_TABS.TRANSACTIONS, [
      generateId("TX"),
      todayISO(),
      isReceiving ? "INCOME" : "EXPENSE",
      "Debt Settlement",
      actualApplied,
      0,
      0,
      0,
      "BANK_TRANSFER",
      acc.id,
      `${acc.account_name} (••${acc.last4})`,
      "debt-settlement",
      `${isReceiving ? "Received from" : "Repaid"} ${debt.person_name}`,
      new Date().toISOString(),
      "",
      "",
    ]);
  }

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
  await requireAuth();
  const p = subscriptionSchema.parse(input);
  const id = generateId("SUB");

  await appendSheetRow(SHEET_TABS.SUBSCRIPTIONS, [
    id,
    p.service_name,
    p.category,
    p.amount,
    p.billing_cycle,
    p.payment_mode,
    p.account_id,
    p.next_renewal_date,
    p.auto_debit,
    p.status,
  ]);
  revalidateAll();
  return { ok: true, id };
}

export async function updateSubscriptionAction(
  id: string,
  input: z.input<typeof subscriptionSchema>
) {
  await requireAuth();
  const validId = idSchema.parse(id);
  const p = subscriptionSchema.parse(input);
  const snapshot = await getFinanceSnapshot();
  if (!snapshot.subscriptions.some((s) => s.id === validId)) {
    throw new Error("Subscription not found");
  }

  await updateSheetRowById(SHEET_TABS.SUBSCRIPTIONS, validId, [
    validId,
    p.service_name,
    p.category,
    p.amount,
    p.billing_cycle,
    p.payment_mode,
    p.account_id,
    p.next_renewal_date,
    p.auto_debit,
    p.status,
  ]);
  revalidateAll();
  return { ok: true };
}

export async function renewSubscriptionAction(id: string) {
  await requireAuth();
  const validId = idSchema.parse(id);
  const snapshot = await getFinanceSnapshot();
  const sub = snapshot.subscriptions.find((s) => s.id === validId);
  if (!sub) throw new Error("Subscription not found");

  const nextRenewal = advanceDateByCycle(
    sub.next_renewal_date || todayISO(),
    sub.billing_cycle
  );

  await updateSheetRowById(SHEET_TABS.SUBSCRIPTIONS, sub.id, [
    sub.id,
    sub.service_name,
    sub.category,
    sub.amount,
    sub.billing_cycle,
    sub.payment_mode,
    sub.account_id,
    nextRenewal,
    sub.auto_debit,
    sub.status,
  ]);

  await applyTransactionBalanceEffect(
    snapshot,
    {
      type: "EXPENSE",
      amount: sub.amount,
      payment_mode: sub.payment_mode,
      account_id: sub.account_id,
    },
    1
  );

  const label = resolveAccountLabel(
    snapshot,
    sub.account_id,
    sub.payment_mode === "CREDIT_CARD"
  );

  await appendSheetRow(SHEET_TABS.TRANSACTIONS, [
    generateId("TX"),
    todayISO(),
    "EXPENSE",
    sub.category || "Subscription",
    sub.amount,
    0,
    0,
    0,
    sub.payment_mode,
    sub.account_id,
    label,
    "subscription",
    `${sub.service_name} (${sub.billing_cycle} renewal)`,
    new Date().toISOString(),
    "",
    "",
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
  await requireAuth();
  const p = rewardSchema.parse(input);
  const id = generateId("RWD");
  const netEffective = Math.max(0, p.gross_spend - p.reward_value);

  await appendSheetRow(SHEET_TABS.REWARDS_CASHBACK, [
    id,
    p.date,
    p.reward_type,
    p.source_brand,
    p.transaction_id,
    p.card_id,
    p.gross_spend,
    p.reward_value,
    netEffective,
    p.reward_type === "GIFT_CARD" ? p.gift_card_balance || p.reward_value : 0,
    p.expiry_date,
    p.status,
    p.notes,
  ]);
  revalidateAll();
  return { ok: true, id };
}

export async function updateRewardAction(
  id: string,
  input: z.input<typeof rewardSchema>
) {
  await requireAuth();
  const validId = idSchema.parse(id);
  const p = rewardSchema.parse(input);
  const snapshot = await getFinanceSnapshot();
  if (!snapshot.rewards.some((r) => r.id === validId)) {
    throw new Error("Reward record not found");
  }
  const netEffective = Math.max(0, p.gross_spend - p.reward_value);

  await updateSheetRowById(SHEET_TABS.REWARDS_CASHBACK, validId, [
    validId,
    p.date,
    p.reward_type,
    p.source_brand,
    p.transaction_id,
    p.card_id,
    p.gross_spend,
    p.reward_value,
    netEffective,
    p.reward_type === "GIFT_CARD" ? p.gift_card_balance : 0,
    p.expiry_date,
    p.status,
    p.notes,
  ]);
  revalidateAll();
  return { ok: true };
}

export async function redeemGiftCardAction(id: string, spendAmount: number) {
  await requireAuth();
  const validId = idSchema.parse(id);
  const spend = positiveAmountSchema.parse(spendAmount);
  const snapshot = await getFinanceSnapshot();
  const reward = snapshot.rewards.find((r) => r.id === validId);
  if (!reward) throw new Error("Reward record not found");
  if (reward.reward_type !== "GIFT_CARD") {
    throw new Error("Only gift card rewards can be redeemed");
  }

  const nextBalance = Math.max(0, reward.gift_card_balance - spend);
  const nextStatus = nextBalance === 0 ? "REDEEMED" : reward.status;

  await updateSheetRowById(SHEET_TABS.REWARDS_CASHBACK, reward.id, [
    reward.id,
    reward.date,
    reward.reward_type,
    reward.source_brand,
    reward.transaction_id,
    reward.card_id,
    reward.gross_spend,
    reward.reward_value,
    reward.net_effective_spend,
    nextBalance,
    reward.expiry_date,
    nextStatus,
    reward.notes,
  ]);
  revalidateAll();
  return { ok: true };
}

const budgetSchema = z.object({
  category: shortTextSchema,
  monthly_limit: z.coerce.number().finite().positive(),
});

export async function upsertBudgetAction(input: z.input<typeof budgetSchema>) {
  await requireAuth();
  const p = budgetSchema.parse(input);
  const snapshot = await getFinanceSnapshot();
  const existing = snapshot.budgets.find(
    (b) => b.category.toLowerCase() === p.category.trim().toLowerCase()
  );

  if (existing) {
    await updateSheetRowById(SHEET_TABS.BUDGETS, existing.id, [
      existing.id,
      p.category.trim(),
      p.monthly_limit,
      new Date().toISOString(),
    ]);
    revalidateAll();
    return { ok: true, id: existing.id };
  }

  const id = generateId("BDG");
  await appendSheetRow(SHEET_TABS.BUDGETS, [
    id,
    p.category.trim(),
    p.monthly_limit,
    new Date().toISOString(),
  ]);
  revalidateAll();
  return { ok: true, id };
}

export async function deleteRecordAction(tabName: string, id: string) {
  await requireAuth();
  const validTab = sheetTabEnum.parse(tabName);
  const validId = idSchema.parse(id);

  if (validTab === SHEET_TABS.TRANSACTIONS) {
    const snapshot = await getFinanceSnapshot();
    const tx = snapshot.transactions.find((t) => t.id === validId);
    if (tx) {
      await applyTransactionBalanceEffect(snapshot, tx, -1);
    }
  }

  await deleteSheetRowById(validTab, validId);
  revalidateAll();
  return { ok: true };
}

export async function refreshDataAction() {
  await requireAuth();
  invalidateFinanceCache();
  revalidateAll();
  return { ok: true };
}
