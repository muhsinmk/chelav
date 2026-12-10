"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, debitAccounts, debts, transactions } from "@/db";
import { requireUserEmail } from "@/lib/auth";
import { generateId, todayISO } from "@/lib/utils";
import {
  buildDebitDeltaUpdate,
  clampNonNegative,
  idSchema,
  invalidateUserCache,
  optionalIdSchema,
  optionalIsoDateSchema,
  optionalTextSchema,
  positiveAmountSchema,
  shortTextSchema,
} from "./_shared";

const debtSchema = z.object({
  person_name: shortTextSchema,
  direction: z.enum(["LENT", "BORROWED"]),
  total_amount: z.coerce.number().finite().positive(),
  settled_amount: z.coerce.number().finite().nonnegative().default(0),
  due_date: optionalIsoDateSchema,
  notes: optionalTextSchema,
});

function buildDebtFields(p: z.infer<typeof debtSchema>, now: string) {
  const settled = Math.min(p.total_amount, clampNonNegative(p.settled_amount));
  const remaining = Math.max(0, p.total_amount - settled);
  const status = remaining === 0 ? "SETTLED" : settled > 0 ? "PARTIAL" : "OPEN";
  return {
    personName: p.person_name,
    direction: p.direction,
    totalAmount: p.total_amount,
    settledAmount: settled,
    remainingAmount: remaining,
    dueDate: p.due_date,
    status,
    notes: p.notes,
    updatedAt: now,
    settledAt: status === "SETTLED" ? now : "",
  };
}

export async function addDebtAction(input: z.input<typeof debtSchema>) {
  const userEmail = await requireUserEmail();
  const p = debtSchema.parse(input);
  const id = generateId("DEBT");
  const now = new Date().toISOString();

  await db.insert(debts).values({
    id,
    userEmail,
    ...buildDebtFields(p, now),
  });

  invalidateUserCache(userEmail, ["debts"]);
  return { ok: true, id };
}

export async function updateDebtAction(
  id: string,
  input: z.input<typeof debtSchema>
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const p = debtSchema.parse(input);
  const now = new Date().toISOString();
  const current = await db
    .select({
      status: debts.status,
      settledAt: debts.settledAt,
      updatedAt: debts.updatedAt,
    })
    .from(debts)
    .where(and(eq(debts.id, validId), eq(debts.userEmail, userEmail)))
    .limit(1);
  if (!current[0]) throw new Error("Debt record not found");
  const fields = buildDebtFields(p, now);
  fields.settledAt =
    fields.status === "SETTLED"
      ? current[0].settledAt ||
        (current[0].status === "SETTLED" ? current[0].updatedAt : now)
      : "";

  const updated = await db
    .update(debts)
    .set(fields)
    .where(and(eq(debts.id, validId), eq(debts.userEmail, userEmail)))
    .returning({ id: debts.id });

  if (updated.length === 0) throw new Error("Debt record not found");
  invalidateUserCache(userEmail, ["debts"]);
  return { ok: true };
}

export async function settleDebtAction(
  debtId: string,
  amountPaid: number,
  accountId = ""
) {
  const userEmail = await requireUserEmail();
  const validDebtId = idSchema.parse(debtId);
  const isCashPayment = accountId === "CASH";
  const validAccountId = isCashPayment ? "" : optionalIdSchema.parse(accountId);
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
        settledAt: status === "SETTLED" ? debt.settledAt || now : "",
      })
      .where(and(eq(debts.id, debt.id), eq(debts.userEmail, userEmail))),
  ];

  if ((validAccountId || isCashPayment) && actualApplied > 0) {
    const acc = accRows[0];
    if (validAccountId && !acc) throw new Error("Bank account not found");
    const isReceiving = debt.direction === "LENT";
    if (acc) {
      ops.push(
        buildDebitDeltaUpdate(
          userEmail,
          acc.id,
          isReceiving ? actualApplied : -actualApplied,
          isReceiving ? actualApplied : 0,
          isReceiving ? 0 : actualApplied,
          now
        )
      );
    }
    ops.push(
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
        paymentMode: isCashPayment ? "CASH" : "BANK_TRANSFER",
        accountId: acc?.id ?? "",
        accountName: isCashPayment
          ? "Cash In Hand"
          : `${acc!.accountName} (••${acc!.last4})`,
        tags: "debt-settlement",
        notes: `${isReceiving ? "Received from" : "Repaid"} ${debt.personName}`,
        createdAt: now,
        toAccountId: "",
        toAccountName: "",
      })
    );
  }

  await Promise.all(ops);
  invalidateUserCache(
    userEmail,
    (validAccountId || isCashPayment) && actualApplied > 0
      ? ["debts", "accounts", "transactions"]
      : ["debts"]
  );
  return { ok: true };
}
