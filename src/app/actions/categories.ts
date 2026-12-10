"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { budgets, categories, db, subscriptions, transactions } from "@/db";
import { requireUserEmail } from "@/lib/auth";
import { getCategoriesData } from "@/lib/data";
import {
  getDefaultCategoryIconKey,
  isValidCategoryIconKey,
} from "@/lib/category-icons";
import { generateId } from "@/lib/utils";
import type { CategoryItem, CategoryMasterType } from "@/types/finance";
import { idSchema, invalidateUserCache } from "./_shared";

const categoryTypeEnum = z.enum(["EXPENSE", "INCOME", "TRANSFER"]);
const categoryNameSchema = z.string().trim().min(1).max(60);
const categoryIconSchema = z.string().trim().max(40).optional().default("");

function resolveSafeIcon(
  iconInput: string,
  name: string,
  type: CategoryMasterType
): string {
  if (iconInput && isValidCategoryIconKey(iconInput)) {
    return iconInput;
  }
  return getDefaultCategoryIconKey(name, type);
}

export async function addCategoryAction(input: {
  type: CategoryMasterType;
  name: string;
  icon?: string;
}): Promise<{ ok: true; category: CategoryItem }> {
  const userEmail = await requireUserEmail();
  const p = z
    .object({
      type: categoryTypeEnum,
      name: categoryNameSchema,
      icon: categoryIconSchema,
    })
    .parse(input);

  const trimmed = p.name.trim();
  const icon = resolveSafeIcon(p.icon, trimmed, p.type);
  const existingList = await getCategoriesData();
  const duplicate = existingList.find(
    (c) => c.type === p.type && c.name.toLowerCase() === trimmed.toLowerCase()
  );
  if (duplicate) {
    throw new Error(
      `"${duplicate.name}" already exists in ${p.type.toLowerCase()} categories.`
    );
  }

  const now = new Date().toISOString();
  const id = generateId("cat");
  await db.insert(categories).values({
    id,
    userEmail,
    type: p.type,
    name: trimmed,
    icon,
    isDefault: false,
    createdAt: now,
  });

  invalidateUserCache(userEmail, ["categories"]);
  return {
    ok: true,
    category: {
      id,
      type: p.type,
      name: trimmed,
      icon,
      is_default: false,
      created_at: now,
    },
  };
}

export async function updateCategoryAction(
  id: string,
  input: { name: string; icon?: string }
) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);
  const p = z
    .object({ name: categoryNameSchema, icon: categoryIconSchema })
    .parse(input);
  const nextName = p.name.trim();

  const existingList = await getCategoriesData();
  const target = existingList.find((c) => c.id === validId);
  if (!target) {
    throw new Error("Category not found.");
  }

  const duplicate = existingList.find(
    (c) =>
      c.id !== validId &&
      c.type === target.type &&
      c.name.toLowerCase() === nextName.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`"${duplicate.name}" already exists in this group.`);
  }

  const renamed = target.name !== nextName;
  const nextIcon = p.icon
    ? resolveSafeIcon(p.icon, nextName, target.type)
    : target.icon || getDefaultCategoryIconKey(nextName, target.type);
  const ops: Promise<unknown>[] = [
    db
      .update(categories)
      .set({ name: nextName, icon: nextIcon })
      .where(
        and(eq(categories.id, validId), eq(categories.userEmail, userEmail))
      ),
  ];

  if (renamed) {
    ops.push(
      db
        .update(transactions)
        .set({ category: nextName })
        .where(
          and(
            eq(transactions.userEmail, userEmail),
            eq(transactions.category, target.name)
          )
        ),
      db
        .update(budgets)
        .set({ category: nextName, updatedAt: new Date().toISOString() })
        .where(
          and(
            eq(budgets.userEmail, userEmail),
            eq(budgets.category, target.name)
          )
        ),
      db
        .update(subscriptions)
        .set({ category: nextName })
        .where(
          and(
            eq(subscriptions.userEmail, userEmail),
            eq(subscriptions.category, target.name)
          )
        )
    );
  }

  await Promise.all(ops);

  invalidateUserCache(
    userEmail,
    renamed
      ? ["categories", "transactions", "budgets", "subscriptions"]
      : ["categories"]
  );
  return { ok: true };
}

export async function deleteCategoryAction(id: string) {
  const userEmail = await requireUserEmail();
  const validId = idSchema.parse(id);

  await db
    .delete(categories)
    .where(
      and(eq(categories.id, validId), eq(categories.userEmail, userEmail))
    );

  invalidateUserCache(userEmail, ["categories"]);
  return { ok: true };
}
