"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, subscriptions, transactions } from "@/db";
import { requireUserEmail } from "@/lib/auth";
import { advanceDateByCycle } from "@/lib/finance-logic";
import { generateId, todayISO } from "@/lib/utils";
import type { PaymentMode } from "@/types/finance";
import {
  buildBalanceEffectPromises,
  fetchAccountLookup,
  idSchema,
  invalidateUserCache,
  isoDateSchema,
  optionalIdSchema,
  paymentModeEnum,
  positiveAmountSchema,
  resolveAccountLabel,
  shortTextSchema,
} from "./_shared";

const subscriptionSchema = z.object({
  service_name: shortTextSchema,
  category: shortTextSchema,
  amount: positiveAmountSchema,
  billing_cycle: z.enum(["MONTHLY", "YEARLY", "QUARTERLY"]),
  payment_mode: paymentModeEnum,
  account_id: optionalIdSchema,
  next_renewal_date: isoDateSchema,
  auto_debit: z.boolean().default(true),
  status: z.enum(["ACTIVE", "PAUSED", "CANCELLED"]).default("ACTIVE"),
});

function buildSubscriptionFields(p: z.infer<typeof subscriptionSchema>) {
  return {
    serviceName: p.service_name,
    category: p.category,
    amount: p.amount,
    billingCycle: p.billing_cycle,
    paymentMode: p.payment_mode,
    accountId: p.account_id,
    nextRenewalDate: p.next_renewal_date,
    autoDebit: p.auto_debit,
    status: p.status,
  };
}

export async function addSubscriptionAction(
  input: z.input<typeof subscriptionSchema>
) {
  const userEmail = await requireUserEmail();
  const p = subscriptionSchema.parse(input);
  const id = generateId("SUB");

  await db.insert(subscriptions).values({
    id,
    userEmail,
    ...buildSubscriptionFields(p),
  });

  invalidateUserCache(userEmail, ["subscriptions"]);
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
    .set(buildSubscriptionFields(p))
    .where(
      and(eq(subscriptions.id, validId), eq(subscriptions.userEmail, userEmail))
    )
    .returning({ id: subscriptions.id });

  if (updated.length === 0) throw new Error("Subscription not found");
  invalidateUserCache(userEmail, ["subscriptions"]);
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

  invalidateUserCache(
    userEmail,
    balanceOps.length > 0
      ? ["subscriptions", "transactions", "cards", "accounts"]
      : ["subscriptions", "transactions"]
  );
  return { ok: true };
}
