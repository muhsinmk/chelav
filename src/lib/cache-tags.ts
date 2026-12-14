export type DataCacheScope =
  | "all"
  | "transactions"
  | "cards"
  | "accounts"
  | "loans"
  | "debts"
  | "debt_people"
  | "subscriptions"
  | "rewards"
  | "budgets"
  | "categories"
  | "security";

export function userCacheTag(userEmail: string, scope: DataCacheScope): string {
  return `chelav:${userEmail.trim().toLowerCase()}:${scope}`;
}
