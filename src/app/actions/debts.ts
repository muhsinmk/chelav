"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, debtPeople, debts, transactions } from "@/db";
import { requireUserEmail } from "@/lib/auth";
import type { DataCacheScope } from "@/lib/cache-tags";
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
  optionalTextSchema,
  positiveAmountSchema,
  shortTextSchema,
} from "./_shared";

const personSchema = z.object({
  name: shortTextSchema,
  phone: z.string().trim().max(40).optional().default(""),
  relation: z.string().trim().max(60).optional().default(""),
  notes: optionalTextSchema,
});

const debtSchema = z
  .object({
    person_id: optionalIdSchema,
    person_name: shortTextSchema,
    direction: z.enum(["LENT", "BORROWED"]),
    total_amount: z.coerce.number().finite().positive(),
    settled_amount: z.coerce.number().finite().nonnegative().default(0),
    due_date: optionalIsoDateSchema,
    notes: optionalTextSchema,
    source_mode: z
      .enum(["BANK", "CASH", "CREDIT_CARD", "NONE"])
      .optional()
      .default("NONE"),
    source_account_id: optionalIdSchema,
    payment_tool: z.string().trim().max(60).optional().default(""),
    fee_amount: z.coerce.number().finite().nonnegative().default(0),
    gst_amount: z.coerce.number().finite().nonnegative().default(0),
    affect_balance_on_create: z.boolean().optional().default(false),
  })
  .superRefine((p, ctx) => {
    if (
      (p.source_mode === "BANK" || p.source_mode === "CREDIT_CARD") &&
      !p.source_account_id
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["source_account_id"],
        message:
          p.source_mode === "CREDIT_CARD"
            ? "Select the credit card used."
            : "Select the bank account used.",
      });
    }
  });

const settleOptionsSchema = z.object({
  payment_mode: z
    .enum(["UPI", "BANK_TRANSFER", "CASH", "CREDIT_CARD", "NONE"])
    .optional(),
  payment_tool: z.string().trim().max(60).optional().default(""),
  settled_date: optionalIsoDateSchema,
  notes: optionalTextSchema,
});

export async function addDebtPersonAction(input: z.input<typeof personSchema>) {
  const userEmail = await requireUserEmail();
  const p = personSchema.parse(input);
  const existing = await db
    .select()
    .from(debtPeople)
    .where(eq(debtPeople.userEmail, userEmail));
  const duplicate = existing.find(
    (row) => row.name.trim().toLowerCase() === p.name.trim().toLowerCase()
  );
  if (duplicate) {
    throw new Error(`"${duplicate.name}" is already in Person Master.`);
  }

  const id = generateId("PER");
  const now = new Date().toISOString();
  await db.insert(debtPeople).values({
    id,
    userEmail,
    name: p.name.trim(),
    phone: p.phone,
    relation: p.relation,
    notes: p.notes,
    createdAt: now,
  });

  invalidateUserCache(userEmail, ["debt_people"]);
  return {
    ok: true,
    person: {
      id,
      name: p.name.trim(),
      phone: p.phone,
      relation: p.relation,
      notes: p.notes,
      created_at: now,
    },
  };
}

export async function updateDebtPersonAction(
  id: string,
  input: z.input<typeof personSchema>
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const p = personSchema.parse(input);
  const existing = await db
    .select()
    .from(debtPeople)
    .where(eq(debtPeople.userEmail, userEmail));
  const current = existing.find((row) => row.id === validId);
  if (!current) throw new Error("Person not found");

  const duplicate = existing.find(
    (row) =>
      row.id !== validId &&
      row.name.trim().toLowerCase() === p.name.trim().toLowerCase()
  );
  if (duplicate) {
    throw new Error(`"${duplicate.name}" already exists in Person Master.`);
  }

  const trimmedName = p.name.trim();
  const ops: Promise<unknown>[] = [
    db
      .update(debtPeople)
      .set({
        name: trimmedName,
        phone: p.phone,
        relation: p.relation,
        notes: p.notes,
      })
      .where(
        and(eq(debtPeople.id, validId), eq(debtPeople.userEmail, userEmail))
      ),
  ];

  const scopes: DataCacheScope[] = ["debt_people"];
  if (current.name !== trimmedName) {
    ops.push(
      db
        .update(debts)
        .set({ personName: trimmedName })
        .where(and(eq(debts.personId, validId), eq(debts.userEmail, userEmail)))
    );
    scopes.push("debts");
  }

  await Promise.all(ops);
  invalidateUserCache(userEmail, scopes);
  return { ok: true };
}

export async function deleteDebtPersonAction(id: string) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  await Promise.all([
    db
      .update(debts)
      .set({ personId: "" })
      .where(and(eq(debts.personId, validId), eq(debts.userEmail, userEmail))),
    db
      .delete(debtPeople)
      .where(
        and(eq(debtPeople.id, validId), eq(debtPeople.userEmail, userEmail))
      ),
  ]);
  invalidateUserCache(userEmail, ["debt_people", "debts"]);
  return { ok: true };
}

async function resolveOrCreatePerson(
  userEmail: string,
  personId: string,
  personName: string,
  now: string
): Promise<{ id: string; name: string; created: boolean }> {
  const rows = await db
    .select({ id: debtPeople.id, name: debtPeople.name })
    .from(debtPeople)
    .where(eq(debtPeople.userEmail, userEmail));

  if (personId) {
    const found = rows.find((r) => r.id === personId);
    if (!found) throw new Error("Selected person not found in Person Master.");
    return { id: found.id, name: found.name, created: false };
  }

  const trimmed = personName.trim();
  const matched = rows.find(
    (r) => r.name.trim().toLowerCase() === trimmed.toLowerCase()
  );
  if (matched) {
    return { id: matched.id, name: matched.name, created: false };
  }

  const newId = generateId("PER");
  await db.insert(debtPeople).values({
    id: newId,
    userEmail,
    name: trimmed,
    phone: "",
    relation: "",
    notes: "",
    createdAt: now,
  });
  return { id: newId, name: trimmed, created: true };
}

function buildDebtFields(
  p: z.infer<typeof debtSchema>,
  resolvedPerson: { id: string; name: string },
  sourceLabel: string,
  now: string
) {
  const settled = Math.min(p.total_amount, clampNonNegative(p.settled_amount));
  const remaining = Math.max(0, p.total_amount - settled);
  const status = remaining === 0 ? "SETTLED" : settled > 0 ? "PARTIAL" : "OPEN";
  const feeAmount =
    p.source_mode === "CREDIT_CARD" ? clampNonNegative(p.fee_amount) : 0;
  const gstAmount =
    p.source_mode === "CREDIT_CARD" ? clampNonNegative(p.gst_amount) : 0;
  return {
    personId: resolvedPerson.id,
    personName: resolvedPerson.name,
    direction: p.direction,
    totalAmount: p.total_amount,
    settledAmount: settled,
    remainingAmount: remaining,
    sourceMode: p.source_mode,
    sourceAccountId:
      p.source_mode === "BANK" || p.source_mode === "CREDIT_CARD"
        ? p.source_account_id
        : "",
    sourceLabel,
    paymentTool: p.source_mode === "NONE" ? "" : p.payment_tool,
    feeAmount,
    gstAmount,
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

  const needsLookup =
    p.source_mode === "BANK" || p.source_mode === "CREDIT_CARD";
  const [resolvedPerson, lookup] = await Promise.all([
    resolveOrCreatePerson(userEmail, p.person_id, p.person_name, now),
    needsLookup
      ? fetchAccountLookup(userEmail)
      : Promise.resolve(emptyAccountLookup()),
  ]);

  let sourceLabel = "";
  let bankAcc: { id: string; accountName: string; last4: string } | undefined;
  let creditCard: { id: string; cardName: string; last4: string } | undefined;

  if (p.source_mode === "BANK") {
    bankAcc = lookup.accounts.get(p.source_account_id);
    if (!bankAcc) throw new Error("Selected bank account not found.");
    sourceLabel = bankAcc.last4
      ? `${bankAcc.accountName} (••${bankAcc.last4})`
      : bankAcc.accountName;
  } else if (p.source_mode === "CREDIT_CARD") {
    creditCard = lookup.cards.get(p.source_account_id);
    if (!creditCard) throw new Error("Selected credit card not found.");
    sourceLabel = creditCard.last4
      ? `${creditCard.cardName} (••${creditCard.last4})`
      : creditCard.cardName;
  } else if (p.source_mode === "CASH") {
    sourceLabel = "Cash In Hand";
  }

  const fields = buildDebtFields(p, resolvedPerson, sourceLabel, now);
  const ops: Promise<unknown>[] = [
    db.insert(debts).values({
      id,
      userEmail,
      ...fields,
      balanceTracked: Boolean(
        p.affect_balance_on_create && p.source_mode !== "NONE"
      ),
    }),
  ];

  const scopes: DataCacheScope[] = resolvedPerson.created
    ? ["debts", "debt_people"]
    : ["debts"];

  if (p.affect_balance_on_create && p.source_mode !== "NONE") {
    const isLent = p.direction === "LENT";
    if (p.source_mode === "BANK" && bankAcc) {
      ops.push(
        buildDebitDeltaUpdate(
          userEmail,
          bankAcc.id,
          isLent ? -p.total_amount : p.total_amount,
          isLent ? 0 : p.total_amount,
          isLent ? p.total_amount : 0,
          now
        ),
        db.insert(transactions).values({
          id: generateId("TX"),
          userEmail,
          date: todayISO(),
          type: isLent ? "EXPENSE" : "INCOME",
          category: isLent ? "Personal Debt Lent" : "Personal Debt Borrowed",
          amount: p.total_amount,
          baseRentAmount: 0,
          platformFee: 0,
          bankFeeGst: 0,
          rentPlatform: p.payment_tool,
          paymentMode: (p.payment_tool
            ? "UPI"
            : "BANK_TRANSFER") as PaymentMode,
          accountId: bankAcc.id,
          accountName: sourceLabel,
          tags: isLent ? "personal-debt,lent" : "personal-debt,borrowed",
          notes: `${isLent ? "Lent to" : "Borrowed from"} ${resolvedPerson.name}${
            p.notes ? ` · ${p.notes}` : ""
          }`,
          createdAt: now,
          toAccountId: "",
          toAccountName: "",
        })
      );
      scopes.push("accounts", "transactions");
    } else if (p.source_mode === "CASH") {
      ops.push(
        db.insert(transactions).values({
          id: generateId("TX"),
          userEmail,
          date: todayISO(),
          type: isLent ? "EXPENSE" : "INCOME",
          category: isLent ? "Personal Debt Lent" : "Personal Debt Borrowed",
          amount: p.total_amount,
          baseRentAmount: 0,
          platformFee: 0,
          bankFeeGst: 0,
          rentPlatform: "",
          paymentMode: "CASH",
          accountId: "CASH",
          accountName: "Cash In Hand",
          tags: isLent ? "personal-debt,lent" : "personal-debt,borrowed",
          notes: `${isLent ? "Lent to" : "Borrowed from"} ${resolvedPerson.name}${
            p.notes ? ` · ${p.notes}` : ""
          }`,
          createdAt: now,
          toAccountId: "",
          toAccountName: "",
        })
      );
      scopes.push("transactions");
    } else if (p.source_mode === "CREDIT_CARD" && creditCard) {
      const fee = clampNonNegative(p.fee_amount);
      const gst = clampNonNegative(p.gst_amount);
      const totalCharged = Math.round((p.total_amount + fee + gst) * 100) / 100;
      ops.push(
        buildCardDeltaUpdate(userEmail, creditCard.id, totalCharged, now),
        db.insert(transactions).values({
          id: generateId("TX"),
          userEmail,
          date: todayISO(),
          type: "EXPENSE",
          category: "Personal Debt Lent",
          amount: totalCharged,
          baseRentAmount: p.total_amount,
          platformFee: fee,
          bankFeeGst: gst,
          rentPlatform: p.payment_tool,
          paymentMode: "CREDIT_CARD",
          accountId: creditCard.id,
          accountName: sourceLabel,
          tags: "personal-debt,lent,credit-card",
          notes: `Lent to ${resolvedPerson.name} via ${
            p.payment_tool ? p.payment_tool.toUpperCase() : "Credit Card"
          }${fee + gst > 0 ? ` (incl. fees ${fee + gst})` : ""}${
            p.notes ? ` · ${p.notes}` : ""
          }`,
          createdAt: now,
          toAccountId: "",
          toAccountName: "",
        })
      );
      scopes.push("cards", "transactions");
    }
  }

  await Promise.all(ops);
  invalidateUserCache(userEmail, Array.from(new Set(scopes)));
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

  const needsLookup =
    p.source_mode === "BANK" || p.source_mode === "CREDIT_CARD";
  const [currentRows, resolvedPerson, lookup] = await Promise.all([
    db
      .select({
        status: debts.status,
        settledAt: debts.settledAt,
        updatedAt: debts.updatedAt,
      })
      .from(debts)
      .where(and(eq(debts.id, validId), eq(debts.userEmail, userEmail)))
      .limit(1),
    resolveOrCreatePerson(userEmail, p.person_id, p.person_name, now),
    needsLookup
      ? fetchAccountLookup(userEmail)
      : Promise.resolve(emptyAccountLookup()),
  ]);

  if (!currentRows[0]) throw new Error("Debt record not found");

  let sourceLabel = "";
  if (p.source_mode === "BANK") {
    const acc = lookup.accounts.get(p.source_account_id);
    if (!acc) throw new Error("Selected bank account not found.");
    sourceLabel = acc.last4
      ? `${acc.accountName} (••${acc.last4})`
      : acc.accountName;
  } else if (p.source_mode === "CREDIT_CARD") {
    const card = lookup.cards.get(p.source_account_id);
    if (!card) throw new Error("Selected credit card not found.");
    sourceLabel = card.last4
      ? `${card.cardName} (••${card.last4})`
      : card.cardName;
  } else if (p.source_mode === "CASH") {
    sourceLabel = "Cash In Hand";
  }

  const fields = buildDebtFields(p, resolvedPerson, sourceLabel, now);
  fields.settledAt =
    fields.status === "SETTLED"
      ? currentRows[0].settledAt ||
        (currentRows[0].status === "SETTLED" ? currentRows[0].updatedAt : now)
      : "";

  const updated = await db
    .update(debts)
    .set(fields)
    .where(and(eq(debts.id, validId), eq(debts.userEmail, userEmail)))
    .returning({ id: debts.id });

  if (updated.length === 0) throw new Error("Debt record not found");
  invalidateUserCache(
    userEmail,
    resolvedPerson.created ? ["debts", "debt_people"] : ["debts"]
  );
  return { ok: true };
}

export async function settleDebtAction(
  debtId: string,
  amountPaid: number,
  accountId = "",
  options?: z.input<typeof settleOptionsSchema>
) {
  const userEmail = await requireUserEmail();
  const validDebtId = idSchema.parse(debtId);
  const paid = positiveAmountSchema.parse(amountPaid);
  const opts = settleOptionsSchema.parse(options ?? {});
  const now = new Date().toISOString();

  const resolvedMode =
    opts.payment_mode ??
    (accountId === "CASH" ? "CASH" : accountId ? "BANK_TRANSFER" : "NONE");
  const isCashPayment = resolvedMode === "CASH";
  const validAccountId =
    resolvedMode === "UPI" ||
    resolvedMode === "BANK_TRANSFER" ||
    resolvedMode === "CREDIT_CARD"
      ? optionalIdSchema.parse(accountId === "CASH" ? "" : accountId)
      : "";

  if (
    (resolvedMode === "UPI" || resolvedMode === "BANK_TRANSFER") &&
    !validAccountId
  ) {
    throw new Error("Select a bank account for this settlement.");
  }
  if (resolvedMode === "CREDIT_CARD" && !validAccountId) {
    throw new Error("Select a credit card for this settlement.");
  }

  const needsLookup = Boolean(validAccountId);
  const [debtRows, lookup] = await Promise.all([
    db
      .select()
      .from(debts)
      .where(and(eq(debts.id, validDebtId), eq(debts.userEmail, userEmail))),
    needsLookup
      ? fetchAccountLookup(userEmail)
      : Promise.resolve(emptyAccountLookup()),
  ]);

  const debt = debtRows[0];
  if (!debt) throw new Error("Debt record not found");
  if (debt.status === "SETTLED" || debt.remainingAmount <= 0) {
    throw new Error("This debt is already fully settled.");
  }

  const actualApplied = Math.min(debt.remainingAmount, paid);
  const settled = Math.min(
    debt.totalAmount,
    debt.settledAmount + actualApplied
  );
  const remaining = Math.max(0, debt.totalAmount - settled);
  const status = remaining === 0 ? "SETTLED" : settled > 0 ? "PARTIAL" : "OPEN";

  const acc =
    resolvedMode === "UPI" || resolvedMode === "BANK_TRANSFER"
      ? lookup.accounts.get(validAccountId)
      : undefined;
  const card =
    resolvedMode === "CREDIT_CARD"
      ? lookup.cards.get(validAccountId)
      : undefined;
  if ((resolvedMode === "UPI" || resolvedMode === "BANK_TRANSFER") && !acc) {
    throw new Error("Bank account not found");
  }
  if (resolvedMode === "CREDIT_CARD" && !card) {
    throw new Error("Credit card not found");
  }

  const settledAccountLabel = isCashPayment
    ? "Cash In Hand"
    : acc
      ? acc.last4
        ? `${acc.accountName} (••${acc.last4})`
        : acc.accountName
      : card
        ? card.last4
          ? `${card.cardName} (••${card.last4})`
          : card.cardName
        : "Record Only";

  const ops: Promise<unknown>[] = [
    db
      .update(debts)
      .set({
        settledAmount: settled,
        remainingAmount: remaining,
        status,
        updatedAt: now,
        settledAt: status === "SETTLED" ? debt.settledAt || now : "",
        settledMode: resolvedMode,
        settledAccountId: isCashPayment ? "CASH" : validAccountId,
        settledAccountLabel,
        settledTool: resolvedMode === "NONE" ? "" : opts.payment_tool,
      })
      .where(and(eq(debts.id, debt.id), eq(debts.userEmail, userEmail))),
  ];

  const scopes: DataCacheScope[] = ["debts"];
  const shouldPostTx = resolvedMode !== "NONE" && actualApplied > 0;

  if (shouldPostTx) {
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
      scopes.push("accounts");
    } else if (card) {
      ops.push(
        buildCardDeltaUpdate(
          userEmail,
          card.id,
          isReceiving ? -actualApplied : actualApplied,
          now
        )
      );
      scopes.push("cards");
    }

    const txPaymentMode: PaymentMode =
      resolvedMode === "CASH"
        ? "CASH"
        : resolvedMode === "UPI"
          ? "UPI"
          : resolvedMode === "CREDIT_CARD"
            ? "CREDIT_CARD"
            : "BANK_TRANSFER";

    ops.push(
      db.insert(transactions).values({
        id: generateId("TX"),
        userEmail,
        date: opts.settled_date || todayISO(),
        type: isReceiving ? "INCOME" : "EXPENSE",
        category: "Debt Settlement",
        amount: actualApplied,
        baseRentAmount: 0,
        platformFee: 0,
        bankFeeGst: 0,
        rentPlatform: opts.payment_tool,
        paymentMode: txPaymentMode,
        accountId: isCashPayment ? "CASH" : validAccountId,
        accountName: settledAccountLabel,
        tags: "debt-settlement",
        notes: `${isReceiving ? "Received from" : "Repaid"} ${debt.personName}${
          opts.notes ? ` · ${opts.notes}` : ""
        }`,
        createdAt: now,
        toAccountId: "",
        toAccountName: "",
      })
    );
    scopes.push("transactions");
  }

  await Promise.all(ops);
  invalidateUserCache(userEmail, Array.from(new Set(scopes)));
  return { ok: true };
}
