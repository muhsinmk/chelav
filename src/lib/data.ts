import "server-only";
import { createHash } from "node:crypto";
import { revalidateTag, unstable_cache } from "next/cache";
import { cache } from "react";
import { and, asc, desc, eq } from "drizzle-orm";
import {
  budgets,
  categories,
  creditCards,
  db,
  debitAccounts,
  debtPeople,
  debts,
  loansEmis,
  rewardsCashback,
  securitySettings,
  subscriptions,
  transactions,
  webauthnCredentials,
} from "@/db";
import { requireUserEmail } from "@/lib/auth";
import { type DataCacheScope, userCacheTag } from "@/lib/cache-tags";
import { getDefaultCategoryIconKey } from "@/lib/category-icons";
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  TRANSFER_CATEGORIES,
} from "@/lib/constants";
import {
  decodePublicKeyHex,
  encodePublicKeyHex,
  normalizeIdleTimeoutMinutes,
  verifyAppLockPassword,
  type IdleTimeoutMinutes,
} from "@/lib/webauthn-crypto";
import type {
  Budget,
  CardNetwork,
  CategoryItem,
  CategoryMasterType,
  CreditCard,
  DebitAccount,
  DebtPerson,
  DebtRecord,
  DebtSettlementMode,
  DebtSourceMode,
  FinanceSnapshot,
  LoanEmi,
  PaymentMode,
  RewardCashback,
  Subscription,
  Transaction,
  TransactionType,
} from "@/types/finance";

export const RECORD_TABLES = {
  TRANSACTIONS: "Transactions",
  CREDIT_CARDS: "Credit_Cards",
  DEBIT_ACCOUNTS: "Debit_Accounts",
  LOANS_EMIS: "Loans_EMIs",
  DEBTS: "Debts",
  SUBSCRIPTIONS: "Subscriptions",
  REWARDS_CASHBACK: "Rewards_Cashback",
  BUDGETS: "Budgets",
} as const;

function createUserCachedQuery<T>(
  scope: Exclude<DataCacheScope, "all">,
  loader: (userEmail: string) => Promise<T>
) {
  return cache((userEmail: string): Promise<T> => {
    const normalized = userEmail.trim().toLowerCase();
    const cached = unstable_cache(
      () => loader(normalized),
      ["chelav-data-v2", scope, normalized],
      {
        revalidate: 300,
        tags: [
          userCacheTag(normalized, "all"),
          userCacheTag(normalized, scope),
        ],
      }
    );
    return cached();
  });
}

const fetchTransactions = createUserCachedQuery(
  "transactions",
  async (userEmail: string): Promise<Transaction[]> => {
    const rows = await db
      .select()
      .from(transactions)
      .where(eq(transactions.userEmail, userEmail))
      .orderBy(desc(transactions.date), desc(transactions.createdAt));

    return rows.map((r) => ({
      id: r.id,
      date: r.date,
      type: r.type as TransactionType,
      category: r.category,
      amount: r.amount,
      base_rent_amount: r.baseRentAmount,
      platform_fee: r.platformFee,
      bank_fee_gst: r.bankFeeGst,
      rent_platform: r.rentPlatform,
      payment_mode: r.paymentMode as PaymentMode,
      account_id: r.accountId,
      account_name: r.accountName,
      tags: r.tags,
      notes: r.notes,
      created_at: r.createdAt,
      to_account_id: r.toAccountId,
      to_account_name: r.toAccountName,
      client_request_id: r.clientRequestId || undefined,
    }));
  }
);

const fetchCreditCards = createUserCachedQuery(
  "cards",
  async (userEmail: string): Promise<CreditCard[]> => {
    const rows = await db
      .select()
      .from(creditCards)
      .where(eq(creditCards.userEmail, userEmail));

    return rows.map((r) => ({
      id: r.id,
      card_name: r.cardName,
      issuer: r.issuer,
      last4: r.last4,
      credit_limit: r.creditLimit,
      used_amount: Math.max(0, r.usedAmount),
      available_balance: Math.max(0, r.availableBalance),
      statement_date: r.statementDate,
      due_date: r.dueDate,
      reward_rate_pct: r.rewardRatePct,
      status: r.status as CreditCard["status"],
      updated_at: r.updatedAt,
      logo_key: r.logoKey || undefined,
      is_primary: r.isPrimary,
      card_network: (r.cardNetwork || undefined) as CardNetwork | undefined,
    }));
  }
);

const fetchDebitAccounts = createUserCachedQuery(
  "accounts",
  async (userEmail: string): Promise<DebitAccount[]> => {
    const rows = await db
      .select()
      .from(debitAccounts)
      .where(eq(debitAccounts.userEmail, userEmail));

    return rows.map((r) => ({
      id: r.id,
      account_name: r.accountName,
      bank_name: r.bankName,
      account_type: r.accountType as DebitAccount["account_type"],
      last4: r.last4,
      current_balance: r.currentBalance,
      total_inflow: Math.max(0, r.totalInflow),
      total_outflow: Math.max(0, r.totalOutflow),
      updated_at: r.updatedAt,
      logo_key: r.logoKey || undefined,
      is_primary: r.isPrimary,
    }));
  }
);

const fetchLoans = createUserCachedQuery(
  "loans",
  async (userEmail: string): Promise<LoanEmi[]> => {
    const rows = await db
      .select()
      .from(loansEmis)
      .where(eq(loansEmis.userEmail, userEmail));

    return rows.map((r) => ({
      id: r.id,
      loan_name: r.loanName,
      lender: r.lender,
      loan_type: r.loanType as LoanEmi["loan_type"],
      linked_card_id: r.linkedCardId,
      credit_mode: (r.creditMode || "NONE") as LoanEmi["credit_mode"],
      credit_account_id: r.creditAccountId,
      principal_amount: r.principalAmount,
      interest_rate_pct: r.interestRatePct,
      tenure_months: r.tenureMonths,
      monthly_emi: r.monthlyEmi,
      last_emi_amount: r.lastEmiAmount,
      paid_installments: r.paidInstallments,
      remaining_installments: r.remainingInstallments,
      emi_day: r.emiDay,
      next_emi_date: r.nextEmiDate,
      end_date: r.endDate,
      already_spent: r.alreadySpent,
      notes: r.notes,
      status: r.status as LoanEmi["status"],
      closed_at: r.closedAt,
    }));
  }
);

const fetchDebtPeople = createUserCachedQuery(
  "debt_people",
  async (userEmail: string): Promise<DebtPerson[]> => {
    const rows = await db
      .select()
      .from(debtPeople)
      .where(eq(debtPeople.userEmail, userEmail))
      .orderBy(asc(debtPeople.name));

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      phone: r.phone,
      relation: r.relation,
      notes: r.notes,
      created_at: r.createdAt,
    }));
  }
);

const fetchDebts = createUserCachedQuery(
  "debts",
  async (userEmail: string): Promise<DebtRecord[]> => {
    const rows = await db
      .select()
      .from(debts)
      .where(eq(debts.userEmail, userEmail));

    return rows.map((r) => ({
      id: r.id,
      person_id: r.personId,
      person_name: r.personName,
      direction: r.direction as DebtRecord["direction"],
      total_amount: r.totalAmount,
      settled_amount: r.settledAmount,
      remaining_amount: Math.max(0, r.remainingAmount),
      source_mode: (r.sourceMode || "NONE") as DebtSourceMode,
      source_account_id: r.sourceAccountId,
      source_label: r.sourceLabel,
      payment_tool: r.paymentTool,
      fee_amount: r.feeAmount,
      gst_amount: r.gstAmount,
      balance_tracked: Boolean(r.balanceTracked),
      settled_mode: (r.settledMode || undefined) as
        DebtSettlementMode | undefined,
      settled_account_id: r.settledAccountId,
      settled_account_label: r.settledAccountLabel,
      settled_tool: r.settledTool,
      due_date: r.dueDate,
      status: r.status as DebtRecord["status"],
      notes: r.notes,
      updated_at: r.updatedAt,
      settled_at: r.settledAt || (r.status === "SETTLED" ? r.updatedAt : ""),
    }));
  }
);

const fetchSubscriptions = createUserCachedQuery(
  "subscriptions",
  async (userEmail: string): Promise<Subscription[]> => {
    const rows = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userEmail, userEmail));

    return rows.map((r) => ({
      id: r.id,
      service_name: r.serviceName,
      category: r.category,
      amount: r.amount,
      billing_cycle: r.billingCycle as Subscription["billing_cycle"],
      payment_mode: r.paymentMode as PaymentMode,
      account_id: r.accountId,
      next_renewal_date: r.nextRenewalDate,
      auto_debit: r.autoDebit,
      status: r.status as Subscription["status"],
    }));
  }
);

const fetchRewards = createUserCachedQuery(
  "rewards",
  async (userEmail: string): Promise<RewardCashback[]> => {
    const rows = await db
      .select()
      .from(rewardsCashback)
      .where(eq(rewardsCashback.userEmail, userEmail))
      .orderBy(desc(rewardsCashback.date));

    return rows.map((r) => ({
      id: r.id,
      date: r.date,
      reward_type: r.rewardType as RewardCashback["reward_type"],
      source_brand: r.sourceBrand,
      transaction_id: r.transactionId,
      card_id: r.cardId,
      gross_spend: r.grossSpend,
      reward_value: r.rewardValue,
      net_effective_spend: Math.max(0, r.netEffectiveSpend),
      gift_card_balance: Math.max(0, r.giftCardBalance),
      voucher_code: r.voucherCode,
      voucher_pin: r.voucherPin,
      expiry_date: r.expiryDate,
      status: r.status as RewardCashback["status"],
      notes: r.notes,
    }));
  }
);

function buildDefaultCategoryRows(userEmail: string, createdAt: string) {
  const groups: Array<{
    type: CategoryMasterType;
    names: readonly string[];
  }> = [
    { type: "EXPENSE", names: EXPENSE_CATEGORIES },
    { type: "INCOME", names: INCOME_CATEGORIES },
    { type: "TRANSFER", names: TRANSFER_CATEGORIES },
  ];

  return groups.flatMap((group) =>
    group.names.map((name) => {
      const hash = createHash("sha256")
        .update(`${userEmail}:${group.type}:${name}`)
        .digest("hex")
        .slice(0, 24);
      return {
        id: `cat_${hash}`,
        userEmail,
        type: group.type,
        name,
        icon: getDefaultCategoryIconKey(name, group.type),
        isDefault: true,
        createdAt,
      };
    })
  );
}

const fetchCategories = createUserCachedQuery(
  "categories",
  async (userEmail: string): Promise<CategoryItem[]> => {
    let rows = await db
      .select()
      .from(categories)
      .where(eq(categories.userEmail, userEmail))
      .orderBy(asc(categories.createdAt), asc(categories.name));

    if (rows.length === 0) {
      const now = new Date().toISOString();
      const seedRows = buildDefaultCategoryRows(userEmail, now);
      await db.insert(categories).values(seedRows).onConflictDoNothing();
      rows = await db
        .select()
        .from(categories)
        .where(eq(categories.userEmail, userEmail))
        .orderBy(asc(categories.createdAt), asc(categories.name));
    }

    return rows.map((r) => ({
      id: r.id,
      type: r.type as CategoryMasterType,
      name: r.name,
      icon:
        r.icon ||
        getDefaultCategoryIconKey(r.name, r.type as CategoryMasterType),
      is_default: r.isDefault,
      created_at: r.createdAt,
    }));
  }
);

const fetchBudgets = createUserCachedQuery(
  "budgets",
  async (userEmail: string): Promise<Budget[]> => {
    const rows = await db
      .select()
      .from(budgets)
      .where(eq(budgets.userEmail, userEmail));

    return rows.map((r) => ({
      id: r.id,
      category: r.category,
      monthly_limit: r.monthlyLimit,
      updated_at: r.updatedAt,
    }));
  }
);

export async function getFinanceSnapshot(): Promise<FinanceSnapshot> {
  const userEmail = await requireUserEmail();

  const [
    txList,
    cardList,
    accountList,
    loanList,
    debtList,
    subList,
    rewardList,
    budgetList,
  ] = await Promise.all([
    fetchTransactions(userEmail),
    fetchCreditCards(userEmail),
    fetchDebitAccounts(userEmail),
    fetchLoans(userEmail),
    fetchDebts(userEmail),
    fetchSubscriptions(userEmail),
    fetchRewards(userEmail),
    fetchBudgets(userEmail),
  ]);

  return {
    transactions: txList,
    creditCards: cardList,
    debitAccounts: accountList,
    loans: loanList,
    debts: debtList,
    subscriptions: subList,
    rewards: rewardList,
    budgets: budgetList,
  };
}

export async function getCardsAndAccountsData(): Promise<{
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
}> {
  const userEmail = await requireUserEmail();
  const [cardList, accountList] = await Promise.all([
    fetchCreditCards(userEmail),
    fetchDebitAccounts(userEmail),
  ]);
  return { creditCards: cardList, debitAccounts: accountList };
}

export async function getAppShellData(): Promise<{
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
  categories: CategoryItem[];
}> {
  const userEmail = await requireUserEmail();
  const [cardList, accountList, categoryList] = await Promise.all([
    fetchCreditCards(userEmail),
    fetchDebitAccounts(userEmail),
    fetchCategories(userEmail),
  ]);
  return {
    creditCards: cardList,
    debitAccounts: accountList,
    categories: categoryList,
  };
}

export async function getCategoriesData(): Promise<CategoryItem[]> {
  const userEmail = await requireUserEmail();
  return fetchCategories(userEmail);
}

export async function getTransactionsPageData(): Promise<{
  transactions: Transaction[];
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
}> {
  const userEmail = await requireUserEmail();
  const [txList, cardList, accountList] = await Promise.all([
    fetchTransactions(userEmail),
    fetchCreditCards(userEmail),
    fetchDebitAccounts(userEmail),
  ]);
  return {
    transactions: txList,
    creditCards: cardList,
    debitAccounts: accountList,
  };
}

export async function getLoansPageData(): Promise<{
  loans: LoanEmi[];
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
}> {
  const userEmail = await requireUserEmail();
  const [loanList, cardList, accountList] = await Promise.all([
    fetchLoans(userEmail),
    fetchCreditCards(userEmail),
    fetchDebitAccounts(userEmail),
  ]);
  return {
    loans: loanList,
    creditCards: cardList,
    debitAccounts: accountList,
  };
}

export async function getDebtsPageData(): Promise<{
  debts: DebtRecord[];
  people: DebtPerson[];
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
}> {
  const userEmail = await requireUserEmail();
  const [debtList, peopleList, cardList, accountList] = await Promise.all([
    fetchDebts(userEmail),
    fetchDebtPeople(userEmail),
    fetchCreditCards(userEmail),
    fetchDebitAccounts(userEmail),
  ]);
  return {
    debts: debtList,
    people: peopleList,
    creditCards: cardList,
    debitAccounts: accountList,
  };
}

export async function getSubscriptionsPageData(): Promise<{
  subscriptions: Subscription[];
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
}> {
  const userEmail = await requireUserEmail();
  const [subList, cardList, accountList] = await Promise.all([
    fetchSubscriptions(userEmail),
    fetchCreditCards(userEmail),
    fetchDebitAccounts(userEmail),
  ]);
  return {
    subscriptions: subList,
    creditCards: cardList,
    debitAccounts: accountList,
  };
}

export async function getRewardsPageData(): Promise<{
  rewards: RewardCashback[];
  transactions: Transaction[];
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
}> {
  const userEmail = await requireUserEmail();
  const [rewardList, txList, cardList, accountList] = await Promise.all([
    fetchRewards(userEmail),
    fetchTransactions(userEmail),
    fetchCreditCards(userEmail),
    fetchDebitAccounts(userEmail),
  ]);
  return {
    rewards: rewardList,
    transactions: txList,
    creditCards: cardList,
    debitAccounts: accountList,
  };
}

export async function getReportsPageData(): Promise<FinanceSnapshot> {
  const userEmail = await requireUserEmail();
  const [
    txList,
    cardList,
    accountList,
    rewardList,
    debtList,
    peopleList,
    budgetList,
  ] = await Promise.all([
    fetchTransactions(userEmail),
    fetchCreditCards(userEmail),
    fetchDebitAccounts(userEmail),
    fetchRewards(userEmail),
    fetchDebts(userEmail),
    fetchDebtPeople(userEmail),
    fetchBudgets(userEmail),
  ]);

  return {
    transactions: txList,
    creditCards: cardList,
    debitAccounts: accountList,
    loans: [],
    debts: debtList,
    debtPeople: peopleList,
    subscriptions: [],
    rewards: rewardList,
    budgets: budgetList,
  };
}

export async function getBudgetsPageData(): Promise<{
  budgets: Budget[];
  transactions: Transaction[];
}> {
  const userEmail = await requireUserEmail();
  const [budgetList, txList] = await Promise.all([
    fetchBudgets(userEmail),
    fetchTransactions(userEmail),
  ]);
  return { budgets: budgetList, transactions: txList };
}

export interface StoredWebAuthnCredential {
  id: string;
  user_email: string;
  credential_id: string;
  public_key: Uint8Array<ArrayBuffer>;
  counter: number;
  transports: string[];
  device_name: string;
  created_at: string;
}

export interface UserSecuritySettings {
  id: string;
  user_email: string;
  biometric_enabled: boolean;
  password_enabled: boolean;
  has_password: boolean;
  idle_timeout_minutes: IdleTimeoutMinutes;
  updated_at: string;
}

export interface UserWebAuthnState {
  credentials: StoredWebAuthnCredential[];
  settings: UserSecuritySettings;
}

function parseTransportsCell(raw: string): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((t): t is string => typeof t === "string")
      : [];
  } catch {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

interface CachedWebAuthnState {
  credentials: Array<{
    id: string;
    user_email: string;
    credential_id: string;
    public_key_hex: string;
    counter: number;
    transports: string[];
    device_name: string;
    created_at: string;
  }>;
  settings: UserSecuritySettings;
}

const fetchWebAuthnState = createUserCachedQuery(
  "security",
  async (normalizedEmail: string): Promise<CachedWebAuthnState> => {
    const [credRows, settingRows] = await Promise.all([
      db
        .select()
        .from(webauthnCredentials)
        .where(eq(webauthnCredentials.userEmail, normalizedEmail)),
      db
        .select()
        .from(securitySettings)
        .where(eq(securitySettings.userEmail, normalizedEmail)),
    ]);

    const existing = settingRows[0];
    const settings: UserSecuritySettings = existing
      ? {
          id: existing.id,
          user_email: existing.userEmail,
          biometric_enabled: existing.biometricEnabled,
          password_enabled:
            existing.passwordEnabled && Boolean(existing.passwordHash),
          has_password: Boolean(existing.passwordHash),
          idle_timeout_minutes: normalizeIdleTimeoutMinutes(
            existing.idleTimeoutMinutes
          ),
          updated_at: existing.updatedAt,
        }
      : {
          id: normalizedEmail,
          user_email: normalizedEmail,
          biometric_enabled: false,
          password_enabled: false,
          has_password: false,
          idle_timeout_minutes: 0,
          updated_at: "",
        };

    return {
      credentials: credRows.map((r) => ({
        id: r.id,
        user_email: r.userEmail,
        credential_id: r.credentialId,
        public_key_hex: r.publicKey,
        counter: r.counter,
        transports: parseTransportsCell(r.transports),
        device_name: r.deviceName,
        created_at: r.createdAt,
      })),
      settings,
    };
  }
);

export async function getWebAuthnStateForUser(
  userEmail: string
): Promise<UserWebAuthnState> {
  const authedEmail = await requireUserEmail();
  const normalizedEmail = userEmail.trim().toLowerCase();
  if (authedEmail !== normalizedEmail) {
    throw new Error("UNAUTHORIZED");
  }

  const cached = await fetchWebAuthnState(normalizedEmail);
  return {
    credentials: cached.credentials.map((c) => ({
      id: c.id,
      user_email: c.user_email,
      credential_id: c.credential_id,
      public_key: decodePublicKeyHex(c.public_key_hex),
      counter: c.counter,
      transports: c.transports,
      device_name: c.device_name,
      created_at: c.created_at,
    })),
    settings: cached.settings,
  };
}

export async function saveWebAuthnCredential(input: {
  id: string;
  userEmail: string;
  credentialId: string;
  publicKey: Uint8Array;
  counter: number;
  transports: string[];
  deviceName: string;
  createdAt: string;
}): Promise<void> {
  const authedEmail = await requireUserEmail();
  const normalizedEmail = input.userEmail.trim().toLowerCase();
  if (authedEmail !== normalizedEmail) {
    throw new Error("UNAUTHORIZED");
  }

  await db.insert(webauthnCredentials).values({
    id: input.id,
    userEmail: normalizedEmail,
    credentialId: input.credentialId,
    publicKey: encodePublicKeyHex(input.publicKey),
    counter: input.counter,
    transports: JSON.stringify(input.transports),
    deviceName: input.deviceName,
    createdAt: input.createdAt,
  });
  revalidateTag(userCacheTag(normalizedEmail, "security"), { expire: 0 });
}

export async function updateWebAuthnCredentialCounter(
  credential: StoredWebAuthnCredential,
  newCounter: number
): Promise<void> {
  const authedEmail = await requireUserEmail();
  const normalizedEmail = credential.user_email.trim().toLowerCase();
  if (authedEmail !== normalizedEmail) {
    throw new Error("UNAUTHORIZED");
  }

  await db
    .update(webauthnCredentials)
    .set({ counter: newCounter })
    .where(
      and(
        eq(webauthnCredentials.id, credential.id),
        eq(webauthnCredentials.userEmail, normalizedEmail)
      )
    );
  revalidateTag(userCacheTag(normalizedEmail, "security"), { expire: 0 });
}

export async function deleteWebAuthnCredentialForUser(
  id: string,
  userEmail: string
): Promise<{ deleted: boolean; remainingCount: number }> {
  const authedEmail = await requireUserEmail();
  const normalizedEmail = userEmail.trim().toLowerCase();
  if (authedEmail !== normalizedEmail) {
    throw new Error("UNAUTHORIZED");
  }

  const deletedRows = await db
    .delete(webauthnCredentials)
    .where(
      and(
        eq(webauthnCredentials.id, id),
        eq(webauthnCredentials.userEmail, normalizedEmail)
      )
    )
    .returning({ id: webauthnCredentials.id });

  if (deletedRows.length === 0) {
    const existing = await db
      .select({ id: webauthnCredentials.id })
      .from(webauthnCredentials)
      .where(eq(webauthnCredentials.userEmail, normalizedEmail));
    return { deleted: false, remainingCount: existing.length };
  }

  const remaining = await db
    .select({ id: webauthnCredentials.id })
    .from(webauthnCredentials)
    .where(eq(webauthnCredentials.userEmail, normalizedEmail));

  if (remaining.length === 0) {
    await db
      .update(securitySettings)
      .set({
        biometricEnabled: false,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(securitySettings.userEmail, normalizedEmail));
  }

  revalidateTag(userCacheTag(normalizedEmail, "security"), { expire: 0 });
  return { deleted: true, remainingCount: remaining.length };
}

export async function upsertUserSecuritySettings(input: {
  userEmail: string;
  biometricEnabled: boolean;
  idleTimeoutMinutes: IdleTimeoutMinutes;
  passwordEnabled?: boolean;
  passwordHash?: string;
}): Promise<UserSecuritySettings> {
  const authedEmail = await requireUserEmail();
  const normalizedEmail = input.userEmail.trim().toLowerCase();
  if (authedEmail !== normalizedEmail) {
    throw new Error("UNAUTHORIZED");
  }

  const updatedAt = new Date().toISOString();
  const idleTimeoutMinutes = normalizeIdleTimeoutMinutes(
    input.idleTimeoutMinutes
  );

  const existing = await db
    .select()
    .from(securitySettings)
    .where(eq(securitySettings.userEmail, normalizedEmail));

  if (existing.length > 0) {
    const nextHash =
      input.passwordHash !== undefined
        ? input.passwordHash
        : existing[0].passwordHash;
    const nextPasswordEnabled =
      input.passwordEnabled !== undefined
        ? input.passwordEnabled && Boolean(nextHash)
        : existing[0].passwordEnabled && Boolean(nextHash);

    await db
      .update(securitySettings)
      .set({
        biometricEnabled: input.biometricEnabled,
        passwordEnabled: nextPasswordEnabled,
        passwordHash: nextHash,
        idleTimeoutMinutes,
        updatedAt,
      })
      .where(
        and(
          eq(securitySettings.id, existing[0].id),
          eq(securitySettings.userEmail, normalizedEmail)
        )
      );
    revalidateTag(userCacheTag(normalizedEmail, "security"), { expire: 0 });
    return {
      id: existing[0].id,
      user_email: normalizedEmail,
      biometric_enabled: input.biometricEnabled,
      password_enabled: nextPasswordEnabled,
      has_password: Boolean(nextHash),
      idle_timeout_minutes: idleTimeoutMinutes,
      updated_at: updatedAt,
    };
  }

  const nextHash = input.passwordHash ?? "";
  const nextPasswordEnabled = Boolean(input.passwordEnabled && nextHash);

  await db.insert(securitySettings).values({
    id: normalizedEmail,
    userEmail: normalizedEmail,
    biometricEnabled: input.biometricEnabled,
    passwordEnabled: nextPasswordEnabled,
    passwordHash: nextHash,
    idleTimeoutMinutes,
    updatedAt,
  });

  revalidateTag(userCacheTag(normalizedEmail, "security"), { expire: 0 });
  return {
    id: normalizedEmail,
    user_email: normalizedEmail,
    biometric_enabled: input.biometricEnabled,
    password_enabled: nextPasswordEnabled,
    has_password: Boolean(nextHash),
    idle_timeout_minutes: idleTimeoutMinutes,
    updated_at: updatedAt,
  };
}

export async function verifyUserAppPassword(
  userEmail: string,
  password: string
): Promise<{
  verified: boolean;
  idleTimeoutMinutes: IdleTimeoutMinutes;
}> {
  const authedEmail = await requireUserEmail();
  const normalizedEmail = userEmail.trim().toLowerCase();
  if (authedEmail !== normalizedEmail) {
    throw new Error("UNAUTHORIZED");
  }

  const rows = await db
    .select({
      passwordEnabled: securitySettings.passwordEnabled,
      passwordHash: securitySettings.passwordHash,
      idleTimeoutMinutes: securitySettings.idleTimeoutMinutes,
    })
    .from(securitySettings)
    .where(eq(securitySettings.userEmail, normalizedEmail));

  const row = rows[0];
  if (!row || !row.passwordEnabled || !row.passwordHash) {
    return { verified: false, idleTimeoutMinutes: 0 };
  }

  return {
    verified: verifyAppLockPassword(password, row.passwordHash),
    idleTimeoutMinutes: normalizeIdleTimeoutMinutes(row.idleTimeoutMinutes),
  };
}
