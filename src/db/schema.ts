import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const transactions = pgTable(
  "transactions",
  {
    id: text("id").primaryKey(),
    userEmail: text("user_email").notNull(),
    date: text("date").notNull(),
    type: text("type").notNull(),
    category: text("category").notNull(),
    amount: doublePrecision("amount").notNull(),
    baseRentAmount: doublePrecision("base_rent_amount").notNull().default(0),
    platformFee: doublePrecision("platform_fee").notNull().default(0),
    bankFeeGst: doublePrecision("bank_fee_gst").notNull().default(0),
    rentPlatform: text("rent_platform").notNull().default(""),
    paymentMode: text("payment_mode").notNull(),
    accountId: text("account_id").notNull().default(""),
    accountName: text("account_name").notNull().default(""),
    tags: text("tags").notNull().default(""),
    notes: text("notes").notNull().default(""),
    createdAt: text("created_at").notNull(),
    toAccountId: text("to_account_id").notNull().default(""),
    toAccountName: text("to_account_name").notNull().default(""),
    clientRequestId: text("client_request_id").notNull().default(""),
  },
  (table) => [
    index("transactions_user_email_date_idx").on(
      table.userEmail,
      table.date.desc()
    ),
    uniqueIndex("transactions_user_client_req_uidx")
      .on(table.userEmail, table.clientRequestId)
      .where(sql`${table.clientRequestId} <> ''`),
  ]
);

export const creditCards = pgTable(
  "credit_cards",
  {
    id: text("id").primaryKey(),
    userEmail: text("user_email").notNull(),
    cardName: text("card_name").notNull(),
    issuer: text("issuer").notNull(),
    last4: text("last4").notNull().default(""),
    creditLimit: doublePrecision("credit_limit").notNull(),
    usedAmount: doublePrecision("used_amount").notNull().default(0),
    availableBalance: doublePrecision("available_balance").notNull(),
    statementDate: integer("statement_date").notNull(),
    dueDate: integer("due_date").notNull(),
    rewardRatePct: doublePrecision("reward_rate_pct").notNull().default(0),
    status: text("status").notNull().default("ACTIVE"),
    updatedAt: text("updated_at").notNull(),
    logoKey: text("logo_key").notNull().default(""),
    isPrimary: boolean("is_primary").notNull().default(false),
    cardNetwork: text("card_network").notNull().default(""),
  },
  (table) => [index("credit_cards_user_email_idx").on(table.userEmail)]
);

export const debitAccounts = pgTable(
  "debit_accounts",
  {
    id: text("id").primaryKey(),
    userEmail: text("user_email").notNull(),
    accountName: text("account_name").notNull(),
    bankName: text("bank_name").notNull(),
    accountType: text("account_type").notNull(),
    last4: text("last4").notNull(),
    currentBalance: doublePrecision("current_balance").notNull().default(0),
    totalInflow: doublePrecision("total_inflow").notNull().default(0),
    totalOutflow: doublePrecision("total_outflow").notNull().default(0),
    updatedAt: text("updated_at").notNull(),
    logoKey: text("logo_key").notNull().default(""),
    isPrimary: boolean("is_primary").notNull().default(false),
  },
  (table) => [index("debit_accounts_user_email_idx").on(table.userEmail)]
);

export const loansEmis = pgTable(
  "loans_emis",
  {
    id: text("id").primaryKey(),
    userEmail: text("user_email").notNull(),
    loanName: text("loan_name").notNull(),
    lender: text("lender").notNull(),
    loanType: text("loan_type").notNull(),
    linkedCardId: text("linked_card_id").notNull().default(""),
    creditMode: text("credit_mode").notNull().default("NONE"),
    creditAccountId: text("credit_account_id").notNull().default(""),
    principalAmount: doublePrecision("principal_amount").notNull(),
    interestRatePct: doublePrecision("interest_rate_pct").notNull().default(0),
    tenureMonths: integer("tenure_months").notNull(),
    monthlyEmi: doublePrecision("monthly_emi").notNull(),
    lastEmiAmount: doublePrecision("last_emi_amount").notNull().default(0),
    paidInstallments: integer("paid_installments").notNull().default(0),
    remainingInstallments: integer("remaining_installments").notNull(),
    emiDay: integer("emi_day").notNull().default(0),
    nextEmiDate: text("next_emi_date").notNull(),
    endDate: text("end_date").notNull().default(""),
    alreadySpent: boolean("already_spent").notNull().default(false),
    notes: text("notes").notNull().default(""),
    status: text("status").notNull().default("ACTIVE"),
    closedAt: text("closed_at").notNull().default(""),
  },
  (table) => [index("loans_emis_user_email_idx").on(table.userEmail)]
);

export const debtPeople = pgTable(
  "debt_people",
  {
    id: text("id").primaryKey(),
    userEmail: text("user_email").notNull(),
    name: text("name").notNull(),
    phone: text("phone").notNull().default(""),
    relation: text("relation").notNull().default(""),
    notes: text("notes").notNull().default(""),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("debt_people_user_email_idx").on(table.userEmail)]
);

export const debts = pgTable(
  "debts",
  {
    id: text("id").primaryKey(),
    userEmail: text("user_email").notNull(),
    personId: text("person_id").notNull().default(""),
    personName: text("person_name").notNull(),
    direction: text("direction").notNull(),
    totalAmount: doublePrecision("total_amount").notNull(),
    settledAmount: doublePrecision("settled_amount").notNull().default(0),
    remainingAmount: doublePrecision("remaining_amount").notNull(),
    sourceMode: text("source_mode").notNull().default("NONE"),
    sourceAccountId: text("source_account_id").notNull().default(""),
    sourceLabel: text("source_label").notNull().default(""),
    paymentTool: text("payment_tool").notNull().default(""),
    feeAmount: doublePrecision("fee_amount").notNull().default(0),
    gstAmount: doublePrecision("gst_amount").notNull().default(0),
    balanceTracked: boolean("balance_tracked").notNull().default(false),
    settledMode: text("settled_mode").notNull().default(""),
    settledAccountId: text("settled_account_id").notNull().default(""),
    settledAccountLabel: text("settled_account_label").notNull().default(""),
    settledTool: text("settled_tool").notNull().default(""),
    dueDate: text("due_date").notNull().default(""),
    status: text("status").notNull().default("OPEN"),
    notes: text("notes").notNull().default(""),
    updatedAt: text("updated_at").notNull(),
    settledAt: text("settled_at").notNull().default(""),
  },
  (table) => [index("debts_user_email_idx").on(table.userEmail)]
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: text("id").primaryKey(),
    userEmail: text("user_email").notNull(),
    serviceName: text("service_name").notNull(),
    category: text("category").notNull(),
    amount: doublePrecision("amount").notNull(),
    billingCycle: text("billing_cycle").notNull(),
    paymentMode: text("payment_mode").notNull(),
    accountId: text("account_id").notNull().default(""),
    nextRenewalDate: text("next_renewal_date").notNull(),
    autoDebit: boolean("auto_debit").notNull().default(true),
    status: text("status").notNull().default("ACTIVE"),
  },
  (table) => [index("subscriptions_user_email_idx").on(table.userEmail)]
);

export const rewardsCashback = pgTable(
  "rewards_cashback",
  {
    id: text("id").primaryKey(),
    userEmail: text("user_email").notNull(),
    date: text("date").notNull(),
    rewardType: text("reward_type").notNull(),
    sourceBrand: text("source_brand").notNull(),
    transactionId: text("transaction_id").notNull().default(""),
    cardId: text("card_id").notNull().default(""),
    grossSpend: doublePrecision("gross_spend").notNull().default(0),
    rewardValue: doublePrecision("reward_value").notNull(),
    netEffectiveSpend: doublePrecision("net_effective_spend").notNull(),
    giftCardBalance: doublePrecision("gift_card_balance").notNull().default(0),
    voucherCode: text("voucher_code").notNull().default(""),
    voucherPin: text("voucher_pin").notNull().default(""),
    expiryDate: text("expiry_date").notNull().default(""),
    status: text("status").notNull().default("ACTIVE"),
    notes: text("notes").notNull().default(""),
  },
  (table) => [
    index("rewards_cashback_user_email_date_idx").on(
      table.userEmail,
      table.date.desc()
    ),
  ]
);

export const budgets = pgTable(
  "budgets",
  {
    id: text("id").primaryKey(),
    userEmail: text("user_email").notNull(),
    category: text("category").notNull(),
    monthlyLimit: doublePrecision("monthly_limit").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("budgets_user_email_idx").on(table.userEmail)]
);

export const webauthnCredentials = pgTable(
  "webauthn_credentials",
  {
    id: text("id").primaryKey(),
    userEmail: text("user_email").notNull(),
    credentialId: text("credential_id").notNull().unique(),
    publicKey: text("public_key").notNull(),
    counter: integer("counter").notNull().default(0),
    transports: text("transports").notNull().default("[]"),
    deviceName: text("device_name").notNull().default("Authenticator"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("webauthn_credentials_user_email_idx").on(table.userEmail)]
);

export const securitySettings = pgTable(
  "security_settings",
  {
    id: text("id").primaryKey(),
    userEmail: text("user_email").notNull(),
    biometricEnabled: boolean("biometric_enabled").notNull().default(false),
    passwordEnabled: boolean("password_enabled").notNull().default(false),
    passwordHash: text("password_hash").notNull().default(""),
    idleTimeoutMinutes: integer("idle_timeout_minutes").notNull().default(0),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("security_settings_user_email_idx").on(table.userEmail)]
);

export const categories = pgTable(
  "categories",
  {
    id: text("id").primaryKey(),
    userEmail: text("user_email").notNull(),
    type: text("type").notNull(), // "EXPENSE" | "INCOME" | "TRANSFER"
    name: text("name").notNull(),
    icon: text("icon").notNull().default(""),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("categories_user_email_idx").on(table.userEmail)]
);
