import type {
  CategoryItem,
  CategoryMasterType,
  TransactionType,
} from "@/types/finance";

export interface CategoryIconMeta {
  key: string;
  label: string;
}

export const CATEGORY_ICON_OPTIONS: readonly CategoryIconMeta[] = [
  { key: "utensils", label: "Food" },
  { key: "shopping-basket", label: "Groceries" },
  { key: "zap", label: "Bills" },
  { key: "shopping-bag", label: "Shopping" },
  { key: "car", label: "Travel" },
  { key: "heart-pulse", label: "Health" },
  { key: "film", label: "Fun" },
  { key: "graduation-cap", label: "Education" },
  { key: "landmark", label: "Loan" },
  { key: "repeat", label: "Recurring" },
  { key: "house", label: "Home / Rent" },
  { key: "banknote", label: "Salary" },
  { key: "laptop", label: "Freelance" },
  { key: "trending-up", label: "Returns" },
  { key: "sparkles", label: "Cashback" },
  { key: "briefcase", label: "Work" },
  { key: "wallet", label: "Wallet" },
  { key: "arrow-right-left", label: "Transfer" },
  { key: "credit-card", label: "Card" },
  { key: "piggy-bank", label: "Savings" },
  { key: "coffee", label: "Cafe" },
  { key: "plane", label: "Flights" },
  { key: "gift", label: "Gift" },
  { key: "dumbbell", label: "Fitness" },
  { key: "paw-print", label: "Pets" },
  { key: "smartphone", label: "Mobile" },
  { key: "wrench", label: "Repairs" },
  { key: "shield-check", label: "Insurance" },
  { key: "receipt", label: "Receipt" },
  { key: "tag", label: "Tag" },
] as const;

const VALID_ICON_KEYS = new Set(CATEGORY_ICON_OPTIONS.map((opt) => opt.key));

const DEFAULT_ICON_BY_NAME: Record<string, string> = {
  "food & dining": "utensils",
  groceries: "shopping-basket",
  "utilities & bills": "zap",
  shopping: "shopping-bag",
  "travel & fuel": "car",
  "health & medical": "heart-pulse",
  entertainment: "film",
  education: "graduation-cap",
  "loan emi": "landmark",
  subscription: "repeat",
  other: "tag",
  rent: "house",
  salary: "banknote",
  freelance: "laptop",
  "dividends / interest": "trending-up",
  "refund / cashback": "sparkles",
  "debt settlement": "briefcase",
  "other income": "wallet",
  "self transfer": "arrow-right-left",
  "credit card bill payment": "credit-card",
  "wallet top-up": "wallet",
  "savings sweep": "piggy-bank",
};

export function isValidCategoryIconKey(key: string): boolean {
  return VALID_ICON_KEYS.has(key);
}

export function getDefaultCategoryIconKey(
  categoryName: string,
  group?: CategoryMasterType | TransactionType
): string {
  const byName = DEFAULT_ICON_BY_NAME[categoryName.trim().toLowerCase()];
  if (byName) return byName;
  if (group === "INCOME") return "wallet";
  if (group === "TRANSFER") return "arrow-right-left";
  if (group === "RENT") return "house";
  return "tag";
}

export function resolveCategoryIconKey(
  categoryName: string,
  options?: {
    categories?: readonly CategoryItem[];
    explicitIconKey?: string;
    group?: CategoryMasterType | TransactionType;
  }
): string {
  if (
    options?.explicitIconKey &&
    VALID_ICON_KEYS.has(options.explicitIconKey)
  ) {
    return options.explicitIconKey;
  }

  const normalized = categoryName.trim().toLowerCase();
  if (normalized && options?.categories) {
    const matched = options.categories.find(
      (c) =>
        c.name.trim().toLowerCase() === normalized &&
        (!options.group || options.group === "RENT" || c.type === options.group)
    );
    if (matched?.icon && VALID_ICON_KEYS.has(matched.icon)) {
      return matched.icon;
    }
  }

  return getDefaultCategoryIconKey(categoryName, options?.group);
}
