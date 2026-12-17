export type TransactionType = "EXPENSE" | "INCOME" | "RENT" | "TRANSFER";
export type PaymentMode =
  "CREDIT_CARD" | "DEBIT_CARD" | "UPI" | "CASH" | "BANK_TRANSFER";
export type CardNetwork =
  "VISA" | "MASTERCARD" | "RUPAY" | "AMEX" | "DINERS" | "OTHER";

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  type: TransactionType;
  category: string;
  amount: number;
  base_rent_amount: number;
  platform_fee: number;
  bank_fee_gst: number;
  rent_platform?: string;
  payment_mode: PaymentMode;
  account_id: string;
  account_name: string;
  tags: string;
  notes: string;
  created_at: string;
  to_account_id?: string;
  to_account_name?: string;
  client_request_id?: string;
  pending_sync?: boolean;
  pending_status?: "PENDING" | "SYNCING" | "FAILED";
  pending_error?: string;
}

export interface CreditCard {
  id: string;
  card_name: string;
  issuer: string;
  last4: string;
  credit_limit: number;
  used_amount: number;
  available_balance: number;
  statement_date: number; // 1-31
  due_date: number; // 1-31
  reward_rate_pct: number;
  status: "ACTIVE" | "FROZEN";
  updated_at: string;
  logo_key?: string;
  is_primary?: boolean;
  card_network?: CardNetwork;
}

export interface DebitAccount {
  id: string;
  account_name: string;
  bank_name: string;
  account_type: "SAVINGS" | "CHECKING" | "WALLET";
  last4: string;
  current_balance: number;
  total_inflow: number;
  total_outflow: number;
  updated_at: string;
  logo_key?: string;
  is_primary?: boolean;
}

export interface LoanEmi {
  id: string;
  loan_name: string;
  lender: string;
  loan_type:
    "PERSONAL_LOAN" | "HOME_LOAN" | "AUTO_LOAN" | "GOLD_LOAN" | "CC_EMI";
  linked_card_id: string;
  principal_amount: number;
  interest_rate_pct: number;
  tenure_months: number;
  monthly_emi: number;
  last_emi_amount?: number;
  paid_installments: number;
  remaining_installments: number;
  emi_day?: number;
  next_emi_date: string; // YYYY-MM-DD
  end_date?: string; // YYYY-MM-DD or ""
  already_spent?: boolean;
  credit_mode?: "BANK" | "CASH" | "NONE";
  credit_account_id?: string;
  notes?: string;
  status: "ACTIVE" | "CLOSED";
  closed_at?: string;
}

export type DebtSourceMode = "BANK" | "CASH" | "CREDIT_CARD" | "NONE";
export type DebtSettlementMode =
  "UPI" | "BANK_TRANSFER" | "CASH" | "CREDIT_CARD" | "NONE";

export interface DebtPerson {
  id: string;
  name: string;
  phone: string;
  relation: string;
  notes: string;
  created_at: string;
}

export interface DebtRecord {
  id: string;
  person_id?: string;
  person_name: string;
  direction: "LENT" | "BORROWED";
  total_amount: number;
  settled_amount: number;
  remaining_amount: number;
  source_mode?: DebtSourceMode;
  source_account_id?: string;
  source_label?: string;
  payment_tool?: string;
  fee_amount?: number;
  gst_amount?: number;
  balance_tracked?: boolean;
  settled_mode?: DebtSettlementMode;
  settled_account_id?: string;
  settled_account_label?: string;
  settled_tool?: string;
  due_date: string; // YYYY-MM-DD
  status: "OPEN" | "PARTIAL" | "SETTLED";
  notes: string;
  updated_at: string;
  settled_at?: string;
}

export interface Subscription {
  id: string;
  service_name: string;
  category: string;
  amount: number;
  billing_cycle: "MONTHLY" | "YEARLY" | "QUARTERLY";
  payment_mode: PaymentMode;
  account_id: string;
  next_renewal_date: string; // YYYY-MM-DD
  auto_debit: boolean;
  status: "ACTIVE" | "PAUSED" | "CANCELLED";
}

export interface RewardCashback {
  id: string;
  date: string; // YYYY-MM-DD
  reward_type: "CASHBACK" | "REWARD_POINTS" | "GIFT_CARD";
  source_brand: string;
  transaction_id: string;
  card_id: string;
  gross_spend: number;
  reward_value: number;
  net_effective_spend: number;
  gift_card_balance: number;
  voucher_code?: string;
  voucher_pin?: string;
  expiry_date: string; // YYYY-MM-DD or ""
  status: "ACTIVE" | "REDEEMED" | "EXPIRED";
  notes: string;
}

export interface Budget {
  id: string;
  category: string;
  monthly_limit: number;
  updated_at: string;
}

export type CategoryMasterType = "EXPENSE" | "INCOME" | "TRANSFER";

export interface CategoryItem {
  id: string;
  type: CategoryMasterType;
  name: string;
  icon?: string;
  is_default: boolean;
  created_at: string;
}

export interface FinanceSnapshot {
  transactions: Transaction[];
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
  loans: LoanEmi[];
  debts: DebtRecord[];
  debtPeople?: DebtPerson[];
  subscriptions: Subscription[];
  rewards: RewardCashback[];
  budgets: Budget[];
}

export type ReportPeriod = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY" | "CUSTOM";
