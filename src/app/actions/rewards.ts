"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, rewardsCashback } from "@/db";
import { requireUserEmail } from "@/lib/auth";
import { generateId } from "@/lib/utils";
import {
  clampNonNegative,
  idSchema,
  invalidateUserCache,
  isoDateSchema,
  optionalIdSchema,
  optionalIsoDateSchema,
  optionalTextSchema,
  positiveAmountSchema,
  shortTextSchema,
} from "./_shared";

const rewardSchema = z.object({
  date: isoDateSchema,
  reward_type: z.enum(["CASHBACK", "REWARD_POINTS", "GIFT_CARD"]),
  source_brand: shortTextSchema,
  transaction_id: optionalIdSchema,
  card_id: optionalIdSchema,
  gross_spend: z.coerce.number().finite().nonnegative().default(0),
  reward_value: positiveAmountSchema,
  gift_card_balance: z.coerce.number().finite().nonnegative().default(0),
  voucher_code: optionalTextSchema,
  voucher_pin: optionalTextSchema,
  expiry_date: optionalIsoDateSchema,
  status: z.enum(["ACTIVE", "REDEEMED", "EXPIRED"]).default("ACTIVE"),
  notes: optionalTextSchema,
});

function buildRewardFields(
  p: z.infer<typeof rewardSchema>,
  fallbackGiftBalance: boolean
) {
  const netEffective = Math.max(0, p.gross_spend - p.reward_value);
  return {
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
        ? clampNonNegative(
            fallbackGiftBalance
              ? p.gift_card_balance || p.reward_value
              : p.gift_card_balance
          )
        : 0,
    voucherCode: p.reward_type === "GIFT_CARD" ? p.voucher_code : "",
    voucherPin: p.reward_type === "GIFT_CARD" ? p.voucher_pin : "",
    expiryDate: p.expiry_date,
    status: p.status,
    notes: p.notes,
  };
}

export async function addRewardAction(input: z.input<typeof rewardSchema>) {
  const userEmail = await requireUserEmail();
  const p = rewardSchema.parse(input);
  const id = generateId("RWD");

  await db.insert(rewardsCashback).values({
    id,
    userEmail,
    ...buildRewardFields(p, true),
  });

  invalidateUserCache(userEmail, ["rewards"]);
  return { ok: true, id };
}

export async function updateRewardAction(
  id: string,
  input: z.input<typeof rewardSchema>
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const p = rewardSchema.parse(input);

  const updated = await db
    .update(rewardsCashback)
    .set(buildRewardFields(p, false))
    .where(
      and(
        eq(rewardsCashback.id, validId),
        eq(rewardsCashback.userEmail, userEmail)
      )
    )
    .returning({ id: rewardsCashback.id });

  if (updated.length === 0) throw new Error("Reward record not found");
  invalidateUserCache(userEmail, ["rewards"]);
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
  if (reward.status === "REDEEMED" || reward.giftCardBalance <= 0) {
    throw new Error("This gift card has no remaining balance to redeem.");
  }
  if (spend > reward.giftCardBalance) {
    throw new Error(
      "Redemption amount exceeds the remaining gift card balance."
    );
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

  invalidateUserCache(userEmail, ["rewards"]);
  return { ok: true };
}
