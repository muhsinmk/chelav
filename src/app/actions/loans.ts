"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, loansEmis, transactions } from "@/db";
import { requireUserEmail } from "@/lib/auth";
import { advanceDateByCycle } from "@/lib/finance-logic";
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
  isoDateSchema,
  optionalIdSchema,
  shortTextSchema,
} from "./_shared";

const loanSchema = z
  .object({
    loan_name: shortTextSchema,
    lender: shortTextSchema,
    loan_type: z.enum(["PERSONAL_LOAN", "HOME_LOAN", "AUTO_LOAN", "CC_EMI"]),
    linked_card_id: optionalIdSchema,
    principal_amount: z.coerce.number().finite().nonnegative().default(0),
    interest_rate_pct: z.coerce.number().finite().nonnegative(),
    tenure_months: z.coerce.number().int().positive(),
    monthly_emi: z.coerce.number().finite().positive(),
    paid_installments: z.coerce.number().int().nonnegative().default(0),
    next_emi_date: isoDateSchema,
    already_spent: z.boolean().optional().default(false),
    status: z.enum(["ACTIVE", "CLOSED"]).optional(),
  })
  .refine((p) => p.already_spent || p.principal_amount > 0, {
    message:
      "Principal amount is required unless the loan is marked as already spent.",
    path: ["principal_amount"],
  });

function buildLoanFields(p: z.infer<typeof loanSchema>) {
  const paid = Math.min(p.tenure_months, Math.max(0, p.paid_installments));
  const remaining = Math.max(0, p.tenure_months - paid);
  return {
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
    alreadySpent: Boolean(p.already_spent),
    status: p.status ?? (remaining === 0 ? "CLOSED" : "ACTIVE"),
  };
}

export async function addLoanEmiAction(input: z.input<typeof loanSchema>) {
  const userEmail = await requireUserEmail();
  const p = loanSchema.parse(input);
  const id = generateId("LOAN");

  await db.insert(loansEmis).values({
    id,
    userEmail,
    ...buildLoanFields(p),
  });

  invalidateUserCache(userEmail, ["loans"]);
  return { ok: true, id };
}

export async function updateLoanEmiAction(
  id: string,
  input: z.input<typeof loanSchema>
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const p = loanSchema.parse(input);

  const updated = await db
    .update(loansEmis)
    .set(buildLoanFields(p))
    .where(and(eq(loansEmis.id, validId), eq(loansEmis.userEmail, userEmail)))
    .returning({ id: loansEmis.id });

  if (updated.length === 0) throw new Error("Loan not found");
  invalidateUserCache(userEmail, ["loans"]);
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
      : Promise.resolve(emptyAccountLookup()),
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
  invalidateUserCache(
    userEmail,
    validSourceId ? ["loans", "cards", "accounts", "transactions"] : ["loans"]
  );
  return { ok: true };
}
