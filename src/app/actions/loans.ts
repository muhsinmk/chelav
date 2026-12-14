"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { creditCards, db, debitAccounts, loansEmis, transactions } from "@/db";
import { requireUserEmail } from "@/lib/auth";
import {
  advanceMonthlyDateWithDay,
  getCurrentLoanEmiAmount,
  validateLoanScheduleDates,
} from "@/lib/finance-logic";
import { generateId, todayISO } from "@/lib/utils";
import type { PaymentMode } from "@/types/finance";
import {
  buildCardDeltaUpdate,
  buildDebitDeltaUpdate,
  clampNonNegative,
  emptyAccountLookup,
  fetchAccountLookup,
  idSchema,
  invalidateUserCache,
  optionalIdSchema,
  optionalIsoDateSchema,
  shortTextSchema,
} from "./_shared";

const loanSchema = z
  .object({
    loan_name: shortTextSchema,
    lender: z.string().trim().max(120).default(""),
    loan_type: z.enum([
      "PERSONAL_LOAN",
      "HOME_LOAN",
      "AUTO_LOAN",
      "GOLD_LOAN",
      "CC_EMI",
    ]),
    linked_card_id: optionalIdSchema,
    principal_amount: z.coerce.number().finite().nonnegative().default(0),
    interest_rate_pct: z.coerce.number().finite().nonnegative().default(0),
    tenure_months: z.coerce.number().int().positive(),
    monthly_emi: z.coerce.number().finite().nonnegative(),
    last_emi_amount: z.coerce.number().finite().nonnegative().default(0),
    paid_installments: z.coerce.number().int().nonnegative().default(0),
    emi_day: z.coerce.number().int().min(0).max(31).default(0),
    next_emi_date: optionalIsoDateSchema,
    end_date: optionalIsoDateSchema,
    already_spent: z.boolean().optional().default(false),
    credit_mode: z.enum(["BANK", "CASH", "NONE"]).optional().default("NONE"),
    credit_account_id: optionalIdSchema,
    credit_balance_on_create: z.boolean().optional().default(false),
    notes: z.string().trim().max(500).optional().default(""),
    status: z.enum(["ACTIVE", "CLOSED"]).optional(),
  })
  .superRefine((p, ctx) => {
    if (p.credit_mode === "BANK" && !p.credit_account_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["credit_account_id"],
        message: "Select the bank account to credit or link.",
      });
    }
    if (p.loan_type !== "GOLD_LOAN" && p.monthly_emi <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["monthly_emi"],
        message: "Enter a positive monthly EMI.",
      });
    }
    if (p.loan_type === "GOLD_LOAN" && !p.end_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["end_date"],
        message: "Select the gold loan maturity date.",
      });
    }
    if (
      (!p.already_spent || p.loan_type === "GOLD_LOAN") &&
      p.principal_amount <= 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["principal_amount"],
        message:
          p.loan_type === "GOLD_LOAN"
            ? "Enter the gold loan principal amount."
            : "Enter the principal amount unless the loan amount is already spent.",
      });
    }
    if (p.loan_type === "CC_EMI" && !p.linked_card_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["linked_card_id"],
        message: "Select the credit card for a Credit Card EMI.",
      });
    }
    if (p.loan_type === "GOLD_LOAN") return;
    const check = validateLoanScheduleDates({
      nextEmiDate: p.next_emi_date,
      endDate: p.end_date,
      tenureMonths: p.tenure_months,
      paidInstallments: p.paid_installments,
      emiDay: p.emi_day,
    });
    if (!check.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["end_date"],
        message:
          check.message ?? "End Date does not match the loan tenure schedule.",
      });
    }
  });

async function validateLoanReferences(
  userEmail: string,
  p: z.infer<typeof loanSchema>
) {
  let creditAccount: {
    id: string;
    accountName: string;
    last4: string;
  } | null = null;

  if (p.linked_card_id) {
    const [card] = await db
      .select({ id: creditCards.id })
      .from(creditCards)
      .where(
        and(
          eq(creditCards.id, p.linked_card_id),
          eq(creditCards.userEmail, userEmail)
        )
      )
      .limit(1);

    if (!card) throw new Error("Linked credit card not found");
  }

  if (p.credit_mode === "BANK" && p.credit_account_id) {
    const [acc] = await db
      .select({
        id: debitAccounts.id,
        accountName: debitAccounts.accountName,
        last4: debitAccounts.last4,
      })
      .from(debitAccounts)
      .where(
        and(
          eq(debitAccounts.id, p.credit_account_id),
          eq(debitAccounts.userEmail, userEmail)
        )
      )
      .limit(1);

    if (!acc) throw new Error("Selected bank account not found");
    creditAccount = acc;
  }

  return { creditAccount };
}

function buildLoanFields(p: z.infer<typeof loanSchema>, closedAt = "") {
  const paid = Math.min(p.tenure_months, Math.max(0, p.paid_installments));
  const remaining = Math.max(0, p.tenure_months - paid);
  const emiDay = p.emi_day >= 1 && p.emi_day <= 31 ? p.emi_day : 0;
  const status = p.status ?? (remaining === 0 ? "CLOSED" : "ACTIVE");
  return {
    loanName: p.loan_name,
    lender: p.lender,
    loanType: p.loan_type,
    linkedCardId: p.linked_card_id,
    principalAmount: p.principal_amount,
    interestRatePct: clampNonNegative(p.interest_rate_pct),
    tenureMonths: p.tenure_months,
    monthlyEmi: p.monthly_emi,
    lastEmiAmount: clampNonNegative(p.last_emi_amount),
    paidInstallments: paid,
    remainingInstallments: remaining,
    emiDay,
    nextEmiDate: p.next_emi_date,
    endDate: p.end_date,
    alreadySpent: Boolean(p.already_spent),
    creditMode: p.credit_mode,
    creditAccountId: p.credit_mode === "BANK" ? p.credit_account_id : "",
    notes: p.notes,
    status,
    closedAt: status === "CLOSED" ? closedAt : "",
  };
}

export async function addLoanEmiAction(input: z.input<typeof loanSchema>) {
  const userEmail = await requireUserEmail();
  const p = loanSchema.parse(input);
  const { creditAccount } = await validateLoanReferences(userEmail, p);
  const id = generateId("LOAN");
  const now = new Date().toISOString();

  const ops: Promise<unknown>[] = [
    db.insert(loansEmis).values({
      id,
      userEmail,
      ...buildLoanFields(p, now),
    }),
  ];
  const tagsToInvalidate: Array<"loans" | "accounts" | "transactions"> = [
    "loans",
  ];

  const shouldCreditAccount =
    !p.already_spent &&
    p.principal_amount > 0 &&
    p.credit_balance_on_create &&
    (p.credit_mode === "BANK" || p.credit_mode === "CASH");

  if (shouldCreditAccount && p.credit_mode === "BANK" && creditAccount) {
    const accountLabel = creditAccount.last4
      ? `${creditAccount.accountName} (••${creditAccount.last4})`
      : creditAccount.accountName;
    ops.push(
      buildDebitDeltaUpdate(
        userEmail,
        creditAccount.id,
        p.principal_amount,
        p.principal_amount,
        0,
        now
      ),
      db.insert(transactions).values({
        id: generateId("TX"),
        userEmail,
        date: todayISO(),
        type: "INCOME",
        category: "Loan Disbursement",
        amount: p.principal_amount,
        baseRentAmount: 0,
        platformFee: 0,
        bankFeeGst: 0,
        paymentMode: "BANK_TRANSFER",
        accountId: creditAccount.id,
        accountName: accountLabel,
        tags: "loan,disbursement",
        notes: `${p.loan_name} disbursement credited`,
        createdAt: now,
        toAccountId: "",
        toAccountName: "",
      })
    );
    tagsToInvalidate.push("accounts", "transactions");
  } else if (shouldCreditAccount && p.credit_mode === "CASH") {
    ops.push(
      db.insert(transactions).values({
        id: generateId("TX"),
        userEmail,
        date: todayISO(),
        type: "INCOME",
        category: "Loan Disbursement",
        amount: p.principal_amount,
        baseRentAmount: 0,
        platformFee: 0,
        bankFeeGst: 0,
        paymentMode: "CASH",
        accountId: "CASH",
        accountName: "Cash",
        tags: "loan,disbursement",
        notes: `${p.loan_name} disbursement received in cash`,
        createdAt: now,
        toAccountId: "",
        toAccountName: "",
      })
    );
    tagsToInvalidate.push("transactions");
  }

  await Promise.all(ops);

  invalidateUserCache(userEmail, tagsToInvalidate);
  return { ok: true, id };
}

export async function updateLoanEmiAction(
  id: string,
  input: z.input<typeof loanSchema>
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const p = loanSchema.parse(input);
  await validateLoanReferences(userEmail, p);
  const current = await db
    .select({ closedAt: loansEmis.closedAt })
    .from(loansEmis)
    .where(and(eq(loansEmis.id, validId), eq(loansEmis.userEmail, userEmail)))
    .limit(1);
  if (!current[0]) throw new Error("Loan not found");
  const fields = buildLoanFields(
    p,
    current[0].closedAt || new Date().toISOString()
  );

  const updated = await db
    .update(loansEmis)
    .set(fields)
    .where(and(eq(loansEmis.id, validId), eq(loansEmis.userEmail, userEmail)))
    .returning({ id: loansEmis.id });

  if (updated.length === 0) throw new Error("Loan not found");
  invalidateUserCache(userEmail, ["loans"]);
  return { ok: true };
}

export async function payLoanInstallmentAction(
  loanId: string,
  sourceAccountId = "",
  installmentsCount = 1,
  paymentAmount?: number,
  updateMonthlyEmi = false
) {
  const userEmail = await requireUserEmail();
  const validLoanId = idSchema.parse(loanId);
  const validSourceId = optionalIdSchema.parse(sourceAccountId);
  const requestedCount = z.coerce
    .number()
    .int()
    .min(1)
    .max(120)
    .parse(installmentsCount);
  const requestedPaymentAmount =
    paymentAmount === undefined
      ? undefined
      : z.coerce
          .number()
          .finite()
          .positive()
          .max(1_000_000_000_000)
          .parse(paymentAmount);
  const shouldUpdateMonthlyEmi = z.boolean().parse(updateMonthlyEmi);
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
      : Promise.resolve(emptyAccountLookup()),
  ]);

  const loan = loanRows[0];
  if (!loan) throw new Error("Loan not found");
  if (loan.loanType === "GOLD_LOAN")
    throw new Error("Gold loans do not have EMIs.");

  const effectiveCount = validSourceId
    ? 1
    : Math.min(Math.max(1, loan.remainingInstallments), requestedCount);
  const installmentAmount = getCurrentLoanEmiAmount({
    monthly_emi: loan.monthlyEmi,
    last_emi_amount: loan.lastEmiAmount,
    remaining_installments: loan.remainingInstallments,
    status: loan.status as "ACTIVE" | "CLOSED",
  });
  const debitAmount =
    installmentAmount > 0 ? installmentAmount : loan.monthlyEmi;
  const actualPaymentAmount = requestedPaymentAmount ?? debitAmount;
  const nextPaid = Math.min(
    loan.tenureMonths,
    loan.paidInstallments + effectiveCount
  );
  const nextRemaining = Math.max(0, loan.tenureMonths - nextPaid);
  if (shouldUpdateMonthlyEmi && effectiveCount !== 1) {
    throw new Error(
      "Update the EMI amount only when marking one installment paid."
    );
  }
  const nextDate = loan.nextEmiDate
    ? advanceMonthlyDateWithDay(
        loan.nextEmiDate,
        loan.emiDay || undefined,
        effectiveCount
      )
    : loan.emiDay >= 1 && loan.emiDay <= 31
      ? advanceMonthlyDateWithDay(todayISO(), loan.emiDay, effectiveCount)
      : "";

  const ops: Promise<unknown>[] = [
    db
      .update(loansEmis)
      .set({
        paidInstallments: nextPaid,
        remainingInstallments: nextRemaining,
        nextEmiDate: nextDate,
        status: nextRemaining === 0 ? "CLOSED" : "ACTIVE",
        closedAt: nextRemaining === 0 ? loan.closedAt || now : "",
        ...(shouldUpdateMonthlyEmi ? { monthlyEmi: actualPaymentAmount } : {}),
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
          -actualPaymentAmount,
          0,
          actualPaymentAmount,
          now
        )
      );
      accountLabel = `${acc.accountName} (••${acc.last4})`;
    } else if (card) {
      ops.push(
        buildCardDeltaUpdate(userEmail, card.id, actualPaymentAmount, now)
      );
      mode = "CREDIT_CARD";
      accountLabel = card.last4
        ? `${card.cardName} (••${card.last4})`
        : card.cardName;
    }

    if (accountLabel) {
      ops.push(
        db.insert(transactions).values({
          id: generateId("TX"),
          userEmail,
          date: todayISO(),
          type: "EXPENSE",
          category: "Loan EMI",
          amount: actualPaymentAmount,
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
  invalidateUserCache(
    userEmail,
    validSourceId ? ["loans", "cards", "accounts", "transactions"] : ["loans"]
  );
  return { ok: true };
}

export async function recordGoldLoanPaymentAction(
  loanId: string,
  input: { amount: number; source_account_id: string }
) {
  const userEmail = await requireUserEmail();
  const validLoanId = idSchema.parse(loanId);
  const payment = z
    .object({
      amount: z.coerce.number().finite().positive().max(1_000_000_000_000),
      source_account_id: idSchema,
    })
    .parse(input);
  const [loanRows, lookup] = await Promise.all([
    db
      .select()
      .from(loansEmis)
      .where(
        and(
          eq(loansEmis.id, validLoanId),
          eq(loansEmis.userEmail, userEmail),
          eq(loansEmis.loanType, "GOLD_LOAN")
        )
      )
      .limit(1),
    fetchAccountLookup(userEmail),
  ]);
  const loan = loanRows[0];
  if (!loan || loan.status !== "ACTIVE")
    throw new Error("Active gold loan not found");
  const paidAmount = Math.round(payment.amount * 100) / 100;
  if (paidAmount <= 0)
    throw new Error("Enter a payment amount of at least 0.01.");
  if (paidAmount > loan.principalAmount) {
    throw new Error("Payment cannot exceed the outstanding principal.");
  }
  const acc = lookup.accounts.get(payment.source_account_id);
  const card = lookup.cards.get(payment.source_account_id);
  if (!acc && !card) throw new Error("Payment account not found");

  const now = new Date().toISOString();
  const remainingPrincipal = Math.max(
    0,
    Math.round((loan.principalAmount - paidAmount) * 100) / 100
  );
  const isClosed = remainingPrincipal === 0;
  const accountLabel = acc
    ? `${acc.accountName} (••${acc.last4})`
    : card!.last4
      ? `${card!.cardName} (••${card!.last4})`
      : card!.cardName;
  const mode: PaymentMode = card ? "CREDIT_CARD" : "BANK_TRANSFER";
  const ops: Promise<unknown>[] = [
    db
      .update(loansEmis)
      .set({
        principalAmount: remainingPrincipal,
        status: isClosed ? "CLOSED" : "ACTIVE",
        closedAt: isClosed ? loan.closedAt || now : "",
        paidInstallments: isClosed ? 1 : 0,
        remainingInstallments: isClosed ? 0 : 1,
      })
      .where(
        and(eq(loansEmis.id, loan.id), eq(loansEmis.userEmail, userEmail))
      ),
    db.insert(transactions).values({
      id: generateId("TX"),
      userEmail,
      date: todayISO(),
      type: "EXPENSE",
      category: "Gold Loan Payment",
      amount: paidAmount,
      baseRentAmount: 0,
      platformFee: 0,
      bankFeeGst: 0,
      paymentMode: mode,
      accountId: payment.source_account_id,
      accountName: accountLabel,
      tags: "gold-loan,principal-payment",
      notes: `${loan.loanName} principal payment; outstanding principal ${remainingPrincipal}`,
      createdAt: now,
      toAccountId: "",
      toAccountName: "",
    }),
  ];
  if (acc) {
    ops.push(
      buildDebitDeltaUpdate(userEmail, acc.id, -paidAmount, 0, paidAmount, now)
    );
  } else if (card) {
    ops.push(buildCardDeltaUpdate(userEmail, card.id, paidAmount, now));
  }
  await Promise.all(ops);
  invalidateUserCache(userEmail, [
    "loans",
    "cards",
    "accounts",
    "transactions",
  ]);
  return { ok: true };
}
