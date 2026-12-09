"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { budgets, db } from "@/db";
import { requireUserEmail } from "@/lib/auth";
import { generateId } from "@/lib/utils";
import {
  invalidateUserCache,
  positiveAmountSchema,
  shortTextSchema,
} from "./_shared";

const budgetSchema = z.object({
  category: shortTextSchema,
  monthly_limit: positiveAmountSchema,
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
    invalidateUserCache(userEmail, ["budgets"]);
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
  invalidateUserCache(userEmail, ["budgets"]);
  return { ok: true, id };
}
