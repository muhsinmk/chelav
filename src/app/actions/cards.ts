"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { creditCards, db, debitAccounts, transactions } from "@/db";
import { requireUserEmail } from "@/lib/auth";
import { generateId, todayISO } from "@/lib/utils";
import {
  buildCardDeltaUpdate,
  buildClearPrimaryOp,
  buildDebitDeltaUpdate,
  clampNonNegative,
  idSchema,
  invalidateUserCache,
  logoKeySchema,
  optionalIdSchema,
  positiveAmountSchema,
  shortTextSchema,
} from "./_shared";

const cardSchema = z.object({
  card_name: shortTextSchema,
  issuer: shortTextSchema,
  last4: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Last 4 must be 4 digits")
    .or(z.literal(""))
    .optional()
    .default(""),
  credit_limit: z.coerce.number().finite().positive(),
  used_amount: z.coerce.number().finite().nonnegative().default(0),
  statement_date: z.coerce.number().int().min(1).max(31),
  due_date: z.coerce.number().int().min(1).max(31),
  reward_rate_pct: z.coerce.number().finite().nonnegative().default(0),
  status: z.enum(["ACTIVE", "FROZEN"]).default("ACTIVE"),
  logo_key: logoKeySchema,
  is_primary: z.boolean().optional().default(false),
  card_network: z
    .enum(["VISA", "MASTERCARD", "RUPAY", "AMEX", "DINERS", "OTHER"])
    .or(z.literal(""))
    .optional()
    .default(""),
});

function buildCardFields(p: z.infer<typeof cardSchema>, now: string) {
  const used = clampNonNegative(p.used_amount);
  const avail = clampNonNegative(p.credit_limit - used);
  return {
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
  };
}

export async function addCreditCardAction(input: z.input<typeof cardSchema>) {
  const userEmail = await requireUserEmail();
  const p = cardSchema.parse(input);
  const id = generateId("CC");
  const now = new Date().toISOString();

  let shouldBePrimary = Boolean(p.is_primary);
  if (!shouldBePrimary) {
    const existingPrimary = await db
      .select({ id: creditCards.id })
      .from(creditCards)
      .where(
        and(
          eq(creditCards.userEmail, userEmail),
          eq(creditCards.isPrimary, true)
        )
      )
      .limit(1);
    if (existingPrimary.length === 0) {
      shouldBePrimary = true;
    }
  }

  const ops: Promise<unknown>[] = [];
  if (shouldBePrimary) {
    ops.push(buildClearPrimaryOp(creditCards, userEmail, now));
  }
  ops.push(
    db.insert(creditCards).values({
      id,
      userEmail,
      ...buildCardFields({ ...p, is_primary: shouldBePrimary }, now),
    })
  );

  await Promise.all(ops);
  invalidateUserCache(userEmail, ["cards"]);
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

  const existing = await db
    .select({ id: creditCards.id })
    .from(creditCards)
    .where(
      and(eq(creditCards.id, validId), eq(creditCards.userEmail, userEmail))
    );
  if (existing.length === 0) throw new Error("Credit card not found");

  const ops: Promise<unknown>[] = [];
  if (p.is_primary) {
    ops.push(buildClearPrimaryOp(creditCards, userEmail, now, validId));
  }
  ops.push(
    db
      .update(creditCards)
      .set(buildCardFields(p, now))
      .where(
        and(eq(creditCards.id, validId), eq(creditCards.userEmail, userEmail))
      )
  );

  await Promise.all(ops);
  invalidateUserCache(userEmail, ["cards"]);
  return { ok: true };
}

export async function setPrimaryCreditCardAction(id: string, isPrimary = true) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const nextPrimary = z.boolean().parse(isPrimary);
  const now = new Date().toISOString();

  const ops: Promise<unknown>[] = [];
  if (nextPrimary) {
    ops.push(buildClearPrimaryOp(creditCards, userEmail, now, validId));
  }

  const updated = await db
    .update(creditCards)
    .set({ isPrimary: nextPrimary, updatedAt: now })
    .where(
      and(eq(creditCards.id, validId), eq(creditCards.userEmail, userEmail))
    )
    .returning({ id: creditCards.id });

  if (updated.length === 0) throw new Error("Credit card not found");
  if (!nextPrimary) {
    const remainingCards = await db
      .select({ id: creditCards.id, isPrimary: creditCards.isPrimary })
      .from(creditCards)
      .where(eq(creditCards.userEmail, userEmail));
    const hasAnotherPrimary = remainingCards.some((c) => c.isPrimary);
    if (!hasAnotherPrimary) {
      const fallback = remainingCards.find((c) => c.id !== validId);
      if (fallback) {
        ops.push(
          db
            .update(creditCards)
            .set({ isPrimary: true, updatedAt: now })
            .where(
              and(
                eq(creditCards.id, fallback.id),
                eq(creditCards.userEmail, userEmail)
              )
            )
        );
      }
    }
  }
  if (ops.length > 0) await Promise.all(ops);

  invalidateUserCache(userEmail, ["cards"]);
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

    const cardLabel = card.last4
      ? `${card.cardName} (••${card.last4})`
      : card.cardName;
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
        accountName: `${acc.accountName} (••${acc.last4}) → ${cardLabel}`,
        tags: "card-bill",
        notes: `Bill payment for ${card.cardName}`,
        createdAt: now,
        toAccountId: card.id,
        toAccountName: cardLabel,
      })
    );
  }

  await Promise.all(ops);
  invalidateUserCache(
    userEmail,
    validSourceId ? ["cards", "accounts", "transactions"] : ["cards"]
  );
  return { ok: true };
}
