"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, debitAccounts } from "@/db";
import { requireUserEmail } from "@/lib/auth";
import { generateId } from "@/lib/utils";
import {
  buildClearPrimaryOp,
  clampNonNegative,
  idSchema,
  invalidateUserCache,
  logoKeySchema,
  shortTextSchema,
} from "./_shared";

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

function buildAccountFields(
  p: z.infer<typeof debitAccountSchema>,
  now: string
) {
  const safeBalance = clampNonNegative(p.current_balance);
  return {
    accountName: p.account_name,
    bankName: p.bank_name,
    accountType: p.account_type,
    last4: p.last4,
    currentBalance: safeBalance,
    updatedAt: now,
    logoKey: p.logo_key,
    isPrimary: p.is_primary,
  };
}

export async function addDebitAccountAction(
  input: z.input<typeof debitAccountSchema>
) {
  const userEmail = await requireUserEmail();
  const p = debitAccountSchema.parse(input);
  const id = generateId("ACC");
  const now = new Date().toISOString();
  const fields = buildAccountFields(p, now);

  const ops: Promise<unknown>[] = [];
  if (p.is_primary) {
    ops.push(buildClearPrimaryOp(debitAccounts, userEmail, now));
  }
  ops.push(
    db.insert(debitAccounts).values({
      id,
      userEmail,
      ...fields,
      totalInflow: fields.currentBalance,
      totalOutflow: 0,
    })
  );

  await Promise.all(ops);
  invalidateUserCache(userEmail, ["accounts"]);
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

  const existing = await db
    .select({ id: debitAccounts.id })
    .from(debitAccounts)
    .where(
      and(eq(debitAccounts.id, validId), eq(debitAccounts.userEmail, userEmail))
    );
  if (existing.length === 0) throw new Error("Debit account not found");

  const ops: Promise<unknown>[] = [];
  if (p.is_primary) {
    ops.push(buildClearPrimaryOp(debitAccounts, userEmail, now, validId));
  }
  ops.push(
    db
      .update(debitAccounts)
      .set(buildAccountFields(p, now))
      .where(
        and(
          eq(debitAccounts.id, validId),
          eq(debitAccounts.userEmail, userEmail)
        )
      )
  );

  await Promise.all(ops);
  invalidateUserCache(userEmail, ["accounts"]);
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
    ops.push(buildClearPrimaryOp(debitAccounts, userEmail, now, validId));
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

  invalidateUserCache(userEmail, ["accounts"]);
  return { ok: true };
}
