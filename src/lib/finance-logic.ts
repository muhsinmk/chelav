import type {
  Budget,
  CreditCard,
  DebitAccount,
  FinanceSnapshot,
  LoanEmi,
  PaymentMode,
  ReportPeriod,
  Subscription,
  Transaction,
  TransactionType,
} from "@/types/finance";

export interface DueReminder {
  cardId: string;
  cardName: string;
  last4: string;
  usedAmount: number;
  dueDay: number;
  nextDueDate: string;
  daysLeft: number;
  urgency: "OVERDUE" | "CRITICAL" | "SOON" | "UPCOMING";
}

export interface UpcomingBillItem {
  id: string;
  title: string;
  kind: "CREDIT_CARD" | "EMI" | "SUBSCRIPTION" | "DEBT";
  amount: number;
  dueDate: string;
  daysLeft: number;
}

export interface PeriodReportSummary {
  period: ReportPeriod;
  startDate: string;
  endDate: string;
  totalIncome: number;
  totalOutflow: number;
  netSavings: number;
  savingsRatePct: number;
  totalRentBase: number;
  totalRentAndBankFees: number;
  totalCashbackSaved: number;
  netEffectiveOutflow: number;
  topCategories: { category: string; amount: number; sharePct: number }[];
  transactions: Transaction[];
}

export function getPrimaryCreditCard(
  creditCards: CreditCard[]
): CreditCard | undefined {
  return (
    creditCards.find((c) => Boolean(c.is_primary) && c.status !== "FROZEN") ??
    creditCards.find((c) => Boolean(c.is_primary)) ??
    creditCards.find((c) => c.status !== "FROZEN") ??
    creditCards[0]
  );
}

export function getPrimaryDebitAccount(
  debitAccounts: DebitAccount[]
): DebitAccount | undefined {
  return debitAccounts.find((a) => Boolean(a.is_primary)) ?? debitAccounts[0];
}

export function getSecondaryDebitAccount(
  debitAccounts: DebitAccount[],
  excludeId?: string
): DebitAccount | undefined {
  const excluded = excludeId ?? getPrimaryDebitAccount(debitAccounts)?.id;
  return debitAccounts.find((a) => a.id !== excluded);
}

function formatLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseLocalYmd(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]) - 1;
    const d = Number(match[3]);
    const parsed = new Date(y, m, d);
    if (
      parsed.getFullYear() === y &&
      parsed.getMonth() === m &&
      parsed.getDate() === d
    ) {
      return parsed;
    }
    return null;
  }
  const fallback = new Date(dateStr);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

export function getNextDueDate(dueDay: number, refDate = new Date()): Date {
  const year = refDate.getFullYear();
  const month = refDate.getMonth();
  const todayStart = new Date(year, month, refDate.getDate());

  const daysInThisMonth = new Date(year, month + 1, 0).getDate();
  const clampedThisMonth = Math.min(Math.max(1, dueDay), daysInThisMonth);
  let candidate = new Date(year, month, clampedThisMonth);

  if (candidate < todayStart) {
    const nextMonth = month + 1;
    const nextYear = year + Math.floor(nextMonth / 12);
    const normMonth = nextMonth % 12;
    const daysInNextMonth = new Date(nextYear, normMonth + 1, 0).getDate();
    candidate = new Date(
      nextYear,
      normMonth,
      Math.min(Math.max(1, dueDay), daysInNextMonth)
    );
  }
  return candidate;
}

export function diffDaysFromToday(
  targetDate: Date,
  refDate = new Date()
): number {
  const startToday = new Date(
    refDate.getFullYear(),
    refDate.getMonth(),
    refDate.getDate()
  );
  const startTarget = new Date(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate()
  );
  return Math.round(
    (startTarget.getTime() - startToday.getTime()) / (1000 * 60 * 60 * 24)
  );
}

export function getCreditCardDueReminders(
  cards: CreditCard[],
  refDate = new Date()
): DueReminder[] {
  return cards
    .filter((c) => c.status === "ACTIVE" && c.used_amount > 0)
    .map((card) => {
      const nextDue = getNextDueDate(card.due_date, refDate);
      const daysLeft = diffDaysFromToday(nextDue, refDate);
      let urgency: DueReminder["urgency"] = "UPCOMING";
      if (daysLeft < 0) urgency = "OVERDUE";
      else if (daysLeft <= 1) urgency = "CRITICAL";
      else if (daysLeft <= 5) urgency = "SOON";

      return {
        cardId: card.id,
        cardName: card.card_name,
        last4: card.last4,
        usedAmount: card.used_amount,
        dueDay: card.due_date,
        nextDueDate: formatLocalYmd(nextDue),
        daysLeft,
        urgency,
      };
    })
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

export function getUpcomingBillsNext7Days(
  snapshot: FinanceSnapshot,
  refDate = new Date()
): UpcomingBillItem[] {
  const items: UpcomingBillItem[] = [];

  for (const r of getCreditCardDueReminders(snapshot.creditCards, refDate)) {
    if (r.daysLeft <= 7) {
      items.push({
        id: r.cardId,
        title: `${r.cardName}${r.last4 ? ` (••${r.last4})` : ""} Bill`,
        kind: "CREDIT_CARD",
        amount: r.usedAmount,
        dueDate: r.nextDueDate,
        daysLeft: r.daysLeft,
      });
    }
  }

  for (const loan of snapshot.loans) {
    if (loan.status !== "ACTIVE") continue;
    const isGoldLoan = loan.loan_type === "GOLD_LOAN";
    const dueDate = isGoldLoan ? loan.end_date : loan.next_emi_date;
    if (!dueDate) continue;
    const d = parseLocalYmd(dueDate);
    if (!d) continue;
    const daysLeft = diffDaysFromToday(d, refDate);
    if (daysLeft >= 0 && daysLeft <= 7) {
      items.push({
        id: loan.id,
        title: isGoldLoan
          ? `${loan.loan_name} Maturity`
          : `${loan.loan_name} EMI`,
        kind: "EMI",
        amount: isGoldLoan
          ? loan.principal_amount
          : getCurrentLoanEmiAmount(loan),
        dueDate,
        daysLeft,
      });
    }
  }

  for (const sub of snapshot.subscriptions) {
    if (sub.status !== "ACTIVE" || !sub.next_renewal_date) continue;
    const d = parseLocalYmd(sub.next_renewal_date);
    if (!d) continue;
    const daysLeft = diffDaysFromToday(d, refDate);
    if (daysLeft >= 0 && daysLeft <= 7) {
      items.push({
        id: sub.id,
        title: `${sub.service_name} Renewal`,
        kind: "SUBSCRIPTION",
        amount: sub.amount,
        dueDate: sub.next_renewal_date,
        daysLeft,
      });
    }
  }

  for (const debt of snapshot.debts) {
    if (
      debt.status === "SETTLED" ||
      debt.direction !== "BORROWED" ||
      !debt.due_date
    ) {
      continue;
    }
    const d = parseLocalYmd(debt.due_date);
    if (!d) continue;
    const daysLeft = diffDaysFromToday(d, refDate);
    if (daysLeft >= 0 && daysLeft <= 7) {
      items.push({
        id: debt.id,
        title: `Repay ${debt.person_name}`,
        kind: "DEBT",
        amount: debt.remaining_amount,
        dueDate: debt.due_date,
        daysLeft,
      });
    }
  }

  return items.sort((a, b) => a.daysLeft - b.daysLeft);
}

export function calculateRentBreakdown(
  baseRent: number,
  platformFee: number,
  bankFeeGst: number
) {
  const totalFees = Math.max(0, platformFee) + Math.max(0, bankFeeGst);
  const totalCost = Math.max(0, baseRent) + totalFees;
  const surchargePct = baseRent > 0 ? (totalFees / baseRent) * 100 : 0;
  return {
    baseRent,
    platformFee,
    bankFeeGst,
    totalFees,
    totalCost,
    surchargePct,
  };
}

export interface BudgetProgress {
  id: string;
  category: string;
  monthlyLimit: number;
  spent: number;
  remaining: number;
  utilizationPct: number;
  status: "OK" | "WARN" | "OVER";
}

export interface ParsedCsvTransaction {
  date: string;
  type: TransactionType;
  category: string;
  amount: number;
  base_rent_amount: number;
  platform_fee: number;
  bank_fee_gst: number;
  rent_platform?: string;
  payment_mode: PaymentMode;
  account_name: string;
  tags: string;
  notes: string;
}

export function advanceDateByCycle(
  dateStr: string,
  cycle: Subscription["billing_cycle"]
): string {
  const base = dateStr ? new Date(`${dateStr}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  const monthsToAdd = cycle === "YEARLY" ? 12 : cycle === "QUARTERLY" ? 3 : 1;
  const targetDay = base.getUTCDate();
  const targetMonth = base.getUTCMonth() + monthsToAdd;
  const targetYear = base.getUTCFullYear() + Math.floor(targetMonth / 12);
  const normMonth = ((targetMonth % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, normMonth + 1, 0)).getUTCDate();
  const result = new Date(
    Date.UTC(targetYear, normMonth, Math.min(targetDay, maxDay))
  );
  return result.toISOString().slice(0, 10);
}

export function formatOrdinalDay(day: number): string {
  const d = Math.trunc(day);
  if (d <= 0) return "";
  const mod100 = d % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${d}th`;
  switch (d % 10) {
    case 1:
      return `${d}st`;
    case 2:
      return `${d}nd`;
    case 3:
      return `${d}rd`;
    default:
      return `${d}th`;
  }
}

export function calculateLoanInterestRatePct({
  principal,
  tenureMonths,
  monthlyEmi,
  lastEmi,
}: {
  principal: number;
  tenureMonths: number;
  monthlyEmi: number;
  lastEmi?: number;
}): number | null {
  const p = Number(principal);
  const n = Math.trunc(Number(tenureMonths));
  const m = Number(monthlyEmi);
  const finalInstallment =
    lastEmi !== undefined && lastEmi > 0 ? Number(lastEmi) : m;

  if (
    !Number.isFinite(p) ||
    !Number.isFinite(n) ||
    !Number.isFinite(m) ||
    !Number.isFinite(finalInstallment) ||
    p <= 0 ||
    n < 1 ||
    m <= 0
  ) {
    return null;
  }

  const totalPayable = (n - 1) * m + finalInstallment;
  if (totalPayable + 0.01 < p) return null;
  if (totalPayable <= p + 0.01) return 0;

  const presentValueAtRate = (monthlyRate: number): number => {
    if (monthlyRate <= 0) return totalPayable;
    let pv = 0;
    let factor = 1 + monthlyRate;
    for (let k = 1; k < n; k++) {
      pv += m / factor;
      factor *= 1 + monthlyRate;
    }
    pv += finalInstallment / factor;
    return pv;
  };

  let low = 0;
  let high = 1;
  while (presentValueAtRate(high) > p && high < 16) {
    high *= 2;
  }
  if (presentValueAtRate(high) > p) return null;

  for (let iter = 0; iter < 60; iter++) {
    const mid = (low + high) / 2;
    if (presentValueAtRate(mid) > p) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const monthlyRate = (low + high) / 2;
  const annualPct = Math.round(monthlyRate * 12 * 100 * 100) / 100;
  return Number.isFinite(annualPct) ? annualPct : null;
}

export function getEffectiveEmiDay(loan: Pick<LoanEmi, "emi_day">): number {
  if (loan.emi_day && loan.emi_day >= 1 && loan.emi_day <= 31) {
    return Math.trunc(loan.emi_day);
  }
  return 0;
}

export function getCurrentLoanEmiAmount(
  loan: Pick<
    LoanEmi,
    "monthly_emi" | "last_emi_amount" | "remaining_installments" | "status"
  >
): number {
  if (loan.status === "CLOSED" || loan.remaining_installments <= 0) return 0;
  if (
    loan.remaining_installments === 1 &&
    loan.last_emi_amount !== undefined &&
    loan.last_emi_amount > 0
  ) {
    return loan.last_emi_amount;
  }
  return loan.monthly_emi;
}

export function getLoanRemainingTotal(
  loan: Pick<
    LoanEmi,
    "monthly_emi" | "last_emi_amount" | "remaining_installments" | "status"
  >
): number {
  if (loan.status === "CLOSED" || loan.remaining_installments <= 0) return 0;
  if (loan.last_emi_amount !== undefined && loan.last_emi_amount > 0) {
    return (
      Math.max(0, loan.remaining_installments - 1) * loan.monthly_emi +
      loan.last_emi_amount
    );
  }
  return loan.remaining_installments * loan.monthly_emi;
}

export function advanceMonthlyDateWithDay(
  dateStr: string,
  emiDay?: number,
  monthsToAdd = 1
): string {
  const base = parseLocalYmd(dateStr);
  if (!base) {
    return advanceDateByCycle(dateStr, "MONTHLY");
  }
  const anchoredDay =
    emiDay && emiDay >= 1 && emiDay <= 31 ? Math.trunc(emiDay) : base.getDate();
  const targetMonth = base.getMonth() + monthsToAdd;
  const targetYear = base.getFullYear() + Math.floor(targetMonth / 12);
  const normMonth = ((targetMonth % 12) + 12) % 12;
  const maxDay = new Date(targetYear, normMonth + 1, 0).getDate();
  return formatLocalYmd(
    new Date(targetYear, normMonth, Math.min(anchoredDay, maxDay))
  );
}

export function estimateLoanEndDate(
  nextEmiDate: string,
  remainingInstallments: number,
  emiDay?: number
): string {
  if (!nextEmiDate || remainingInstallments <= 0) return "";
  return advanceMonthlyDateWithDay(
    nextEmiDate,
    emiDay,
    Math.max(0, Math.trunc(remainingInstallments) - 1)
  );
}

export function getNextEmiDateForDay(
  emiDay: number,
  refDate = new Date()
): string {
  return formatLocalYmd(getNextDueDate(emiDay, refDate));
}

export interface LoanDateRangeCheck {
  valid: boolean;
  reason?: "END_BEFORE_START" | "MONTHS_MISMATCH";
  spanMonths?: number;
  expectedEndDate?: string;
  suggestedNextEmiDate?: string;
  suggestedTotalTenure?: number;
  message?: string;
}

export function countInclusiveMonths(
  startDateStr: string,
  endDateStr: string
): number | null {
  const start = parseLocalYmd(startDateStr);
  const end = parseLocalYmd(endDateStr);
  if (!start || !end) return null;
  return (
    (end.getFullYear() - start.getFullYear()) * 12 +
    (end.getMonth() - start.getMonth()) +
    1
  );
}

export function validateLoanScheduleDates({
  nextEmiDate,
  endDate,
  tenureMonths,
  paidInstallments = 0,
  emiDay,
}: {
  nextEmiDate: string;
  endDate: string;
  tenureMonths: number;
  paidInstallments?: number;
  emiDay?: number;
}): LoanDateRangeCheck {
  if (!nextEmiDate || !endDate) {
    return { valid: true };
  }
  const start = parseLocalYmd(nextEmiDate);
  const end = parseLocalYmd(endDate);
  if (!start || !end) {
    return { valid: true };
  }
  if (end < start) {
    return {
      valid: false,
      reason: "END_BEFORE_START",
      message: "End Date cannot be earlier than Next / Start EMI Date.",
    };
  }
  const safeTenure = Math.max(0, Math.trunc(tenureMonths));
  const safePaid = Math.min(
    safeTenure,
    Math.max(0, Math.trunc(paidInstallments))
  );
  const remaining = Math.max(0, safeTenure - safePaid);
  if (remaining <= 0) {
    return { valid: true };
  }
  const spanMonths = countInclusiveMonths(nextEmiDate, endDate);
  if (spanMonths !== null && spanMonths !== remaining) {
    const expectedEndDate = estimateLoanEndDate(
      nextEmiDate,
      remaining,
      emiDay || undefined
    );
    const suggestedNextEmiDate =
      safePaid > 0 && spanMonths === safeTenure
        ? advanceMonthlyDateWithDay(nextEmiDate, emiDay || undefined, safePaid)
        : undefined;
    const suggestedTotalTenure = spanMonths + safePaid;
    const label =
      safePaid > 0
        ? `${remaining} remaining EMI${remaining === 1 ? "" : "s"} (out of ${safeTenure})`
        : `${safeTenure} month${safeTenure === 1 ? "" : "s"} tenure`;
    return {
      valid: false,
      reason: "MONTHS_MISMATCH",
      spanMonths,
      expectedEndDate,
      suggestedNextEmiDate,
      suggestedTotalTenure,
      message: suggestedNextEmiDate
        ? `Dates cover all ${safeTenure} months, while ${safePaid} EMI${safePaid === 1 ? " is" : "s are"} already paid (${remaining} remaining). Advance Next EMI Date to your next unpaid installment or adjust End Date.`
        : `Start/Next EMI Date to End Date spans ${spanMonths} EMI month${spanMonths === 1 ? "" : "s"}, which doesn't match ${label}.`,
    };
  }
  return { valid: true, spanMonths: spanMonths ?? undefined };
}

export function buildPeriodReport(
  snapshot: FinanceSnapshot,
  period: ReportPeriod,
  refDate = new Date(),
  options?: { startDate?: string; endDate?: string; category?: string }
): PeriodReportSummary {
  const end = new Date(
    refDate.getFullYear(),
    refDate.getMonth(),
    refDate.getDate(),
    23,
    59,
    59
  );
  const start = new Date(
    refDate.getFullYear(),
    refDate.getMonth(),
    refDate.getDate()
  );

  if (period === "WEEKLY") {
    start.setDate(start.getDate() - 6);
  } else if (period === "MONTHLY") {
    start.setDate(1);
  } else if (period === "YEARLY") {
    start.setMonth(0, 1);
  }

  const formatLocalISO = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const startStr =
    period === "CUSTOM" && options?.startDate
      ? options.startDate
      : formatLocalISO(start);
  const endStr =
    period === "CUSTOM" && options?.endDate
      ? options.endDate
      : formatLocalISO(end);
  const categoryFilter = options?.category?.trim();

  const filteredTx = snapshot.transactions.filter((t) => {
    if (t.date < startStr || t.date > endStr) return false;
    if (categoryFilter && categoryFilter !== "ALL") {
      if (categoryFilter === "Rent (Base)" || categoryFilter === "Rent") {
        return t.type === "RENT" || t.category === categoryFilter;
      }
      return t.category === categoryFilter;
    }
    return true;
  });

  let totalIncome = 0;
  let totalOutflow = 0;
  let totalRentBase = 0;
  let totalRentAndBankFees = 0;
  const categoryTotals = new Map<string, number>();

  for (const tx of filteredTx) {
    if (tx.type === "INCOME") {
      totalIncome += tx.amount;
    } else if (tx.type === "EXPENSE" || tx.type === "RENT") {
      totalOutflow += tx.amount;
      if (tx.type === "RENT") {
        totalRentBase += tx.base_rent_amount;
        const fees = (tx.platform_fee || 0) + (tx.bank_fee_gst || 0);
        totalRentAndBankFees += fees;
        categoryTotals.set(
          "Rent (Base)",
          (categoryTotals.get("Rent (Base)") || 0) + tx.base_rent_amount
        );
        if (fees > 0) {
          categoryTotals.set(
            "Rent & Bank Fees",
            (categoryTotals.get("Rent & Bank Fees") || 0) + fees
          );
        }
      } else {
        const cat = tx.category || "Uncategorized";
        categoryTotals.set(cat, (categoryTotals.get(cat) || 0) + tx.amount);
      }
    }
  }

  const filteredRewards = snapshot.rewards.filter(
    (r) => r.date >= startStr && r.date <= endStr
  );
  const totalCashbackSaved = filteredRewards.reduce(
    (sum, r) => sum + (r.reward_value || 0),
    0
  );

  const netSavings = totalIncome - totalOutflow;
  const savingsRatePct = totalIncome > 0 ? (netSavings / totalIncome) * 100 : 0;

  const topCategories = Array.from(categoryTotals.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      sharePct: totalOutflow > 0 ? (amount / totalOutflow) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    period,
    startDate: startStr,
    endDate: endStr,
    totalIncome,
    totalOutflow,
    netSavings,
    savingsRatePct,
    totalRentBase,
    totalRentAndBankFees,
    totalCashbackSaved,
    netEffectiveOutflow: Math.max(0, totalOutflow - totalCashbackSaved),
    topCategories,
    transactions: filteredTx.sort((a, b) => b.date.localeCompare(a.date)),
  };
}

export function computeMonthlyBudgetProgress(
  budgets: Budget[],
  transactions: Transaction[],
  refDate = new Date()
): BudgetProgress[] {
  const monthPrefix = `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, "0")}`;
  const spentByCategory = new Map<string, number>();

  for (const tx of transactions) {
    if (!tx.date.startsWith(monthPrefix)) continue;
    if (tx.type !== "EXPENSE" && tx.type !== "RENT") continue;
    const key = tx.type === "RENT" ? "Rent" : tx.category;
    spentByCategory.set(key, (spentByCategory.get(key) ?? 0) + tx.amount);
  }

  return budgets
    .map((b) => {
      const spent = spentByCategory.get(b.category) ?? 0;
      const limit = Math.max(0, b.monthly_limit);
      const utilizationPct = limit > 0 ? (spent / limit) * 100 : 0;
      const status: BudgetProgress["status"] =
        utilizationPct >= 100 ? "OVER" : utilizationPct >= 80 ? "WARN" : "OK";
      return {
        id: b.id,
        category: b.category,
        monthlyLimit: limit,
        spent,
        remaining: limit - spent,
        utilizationPct,
        status,
      };
    })
    .sort((a, b) => b.utilizationPct - a.utilizationPct);
}

function splitCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

const VALID_TYPES = new Set<TransactionType>([
  "EXPENSE",
  "INCOME",
  "RENT",
  "TRANSFER",
]);
const VALID_MODES = new Set<PaymentMode>([
  "CREDIT_CARD",
  "DEBIT_CARD",
  "UPI",
  "CASH",
  "BANK_TRANSFER",
]);

function normalizeCsvDate(raw: string): string {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return "";
}

export function parseTransactionsCsv(csvText: string): {
  rows: ParsedCsvTransaction[];
  errors: string[];
} {
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      rows: [],
      errors: ["CSV must contain a header row and at least one data row."],
    };
  }

  const headers = splitCsvRow(lines[0]).map((h) => h.toLowerCase());
  const col = (...names: string[]) => {
    for (const n of names) {
      const idx = headers.indexOf(n);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const dateIdx = col("date", "transaction date", "txn date");
  const typeIdx = col("type", "transaction type");
  const catIdx = col("category");
  const amtIdx = col("amount", "debit", "value");
  const baseRentIdx = col("base rent", "base_rent_amount");
  const platFeeIdx = col("platform fee", "platform_fee");
  const bankFeeIdx = col("bank fee + gst", "bank_fee_gst");
  const rentPlatformIdx = col("rent platform", "rent_platform", "platform");
  const modeIdx = col("payment mode", "payment_mode", "mode");
  const accountIdx = col("account", "account_name");
  const tagsIdx = col("tags");
  const notesIdx = col("notes", "description", "narration", "memo");

  if (dateIdx === -1 || amtIdx === -1) {
    return {
      rows: [],
      errors: ["CSV header must include at least 'Date' and 'Amount' columns."],
    };
  }

  const rows: ParsedCsvTransaction[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvRow(lines[i]);
    const date = normalizeCsvDate(cells[dateIdx] ?? "");
    const rawAmt = Number(String(cells[amtIdx] ?? "").replace(/[^0-9.-]/g, ""));
    if (!date || !Number.isFinite(rawAmt) || rawAmt === 0) {
      errors.push(`Row ${i + 1}: invalid date or amount.`);
      continue;
    }

    const rawType = String(cells[typeIdx] ?? "")
      .trim()
      .toUpperCase() as TransactionType;
    const type: TransactionType = VALID_TYPES.has(rawType)
      ? rawType
      : rawAmt < 0
        ? "EXPENSE"
        : typeIdx !== -1
          ? "EXPENSE"
          : "EXPENSE";

    const rawMode = String(cells[modeIdx] ?? "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "_") as PaymentMode;
    const payment_mode: PaymentMode = VALID_MODES.has(rawMode)
      ? rawMode
      : "BANK_TRANSFER";

    const numAt = (idx: number) => {
      if (idx === -1) return 0;
      const n = Number(String(cells[idx] ?? "").replace(/[^0-9.-]/g, ""));
      return Number.isFinite(n) ? Math.max(0, n) : 0;
    };

    const base_rent_amount = numAt(baseRentIdx);
    const platform_fee = numAt(platFeeIdx);
    const bank_fee_gst = numAt(bankFeeIdx);
    const amount = Math.abs(rawAmt);

    rows.push({
      date,
      type,
      category:
        (catIdx !== -1 && cells[catIdx]) ||
        (type === "RENT"
          ? "Rent"
          : type === "INCOME"
            ? "Other Income"
            : "Other"),
      amount,
      base_rent_amount: type === "RENT" ? base_rent_amount || amount : 0,
      platform_fee: type === "RENT" ? platform_fee : 0,
      bank_fee_gst: type === "RENT" ? bank_fee_gst : 0,
      rent_platform:
        type === "RENT" && rentPlatformIdx !== -1
          ? (cells[rentPlatformIdx] ?? "").trim().toLowerCase()
          : "",
      payment_mode,
      account_name: accountIdx !== -1 ? (cells[accountIdx] ?? "") : "",
      tags: tagsIdx !== -1 ? (cells[tagsIdx] ?? "") : "",
      notes: notesIdx !== -1 ? (cells[notesIdx] ?? "") : "",
    });
  }

  return { rows, errors };
}

export type HomePeriod = "WEEK" | "MONTH" | "YEAR";

const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  UPI: "UPI",
  CREDIT_CARD: "Credit Card",
  DEBIT_CARD: "Debit Card",
  CASH: "Cash",
  BANK_TRANSFER: "Bank Transfer",
};

/** Returns a concise human-readable label for a transaction payment mode. */
export function formatPaymentModeLabel(mode: PaymentMode | string): string {
  return PAYMENT_MODE_LABELS[mode as PaymentMode] ?? mode;
}

/** Formats a YYYY-MM key into a readable month and year heading (e.g. "December 2026"). */
export function formatMonthLabel(monthKey: string, locale = "en-IN"): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) return monthKey;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!year || month < 1 || month > 12) return monthKey;
  return new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

/** Shifts a YYYY-MM month key backward or forward by the given number of months. */
export function shiftMonthKey(monthKey: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) return monthKey;
  const d = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1 + delta, 1)
  );
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Lists unique YYYY-MM keys descending, always ensuring `currentMonthKey` is included. */
export function listAvailableMonths(
  records: Pick<Transaction, "date">[],
  currentMonthKey: string
): string[] {
  const set = new Set<string>();
  if (/^\d{4}-\d{2}$/.test(currentMonthKey)) {
    set.add(currentMonthKey);
  }
  for (const r of records) {
    if (r.date && /^\d{4}-\d{2}/.test(r.date)) {
      set.add(r.date.slice(0, 7));
    }
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

function addDaysUtcYmd(ymd: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return ymd;
  const d = new Date(
    Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]) + deltaDays
    )
  );
  return d.toISOString().slice(0, 10);
}

/** Formats a YYYY-MM-DD transaction date relative to `todayYmd` ("Today", "Yesterday", or day/date). */
export function formatDayGroupLabel(
  dateYmd: string,
  todayYmd: string,
  locale = "en-IN"
): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateYmd)) return dateYmd || "Undated";
  if (dateYmd === todayYmd) return "Today";
  if (dateYmd === addDaysUtcYmd(todayYmd, -1)) return "Yesterday";

  const [y, m, d] = dateYmd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const sameYear = todayYmd.slice(0, 4) === dateYmd.slice(0, 4);
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
    timeZone: "UTC",
  }).format(dt);
}

export interface TransactionDayGroup {
  dateKey: string;
  label: string;
  inflow: number;
  outflow: number;
  items: Transaction[];
}

/** Groups transactions chronologically (newest first) by day with Today/Yesterday headings and daily totals. */
export function groupTransactionsByDay(
  transactions: Transaction[],
  todayYmd: string,
  locale = "en-IN"
): TransactionDayGroup[] {
  const sorted = [...transactions].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      (b.created_at || "").localeCompare(a.created_at || "")
  );

  const groups: TransactionDayGroup[] = [];
  const indexByDate = new Map<string, number>();

  for (const tx of sorted) {
    const dateKey = tx.date?.slice(0, 10) || "Unknown";
    const existingIdx = indexByDate.get(dateKey);
    const addInflow = tx.type === "INCOME" ? tx.amount : 0;
    const addOutflow =
      tx.type === "EXPENSE" || tx.type === "RENT" ? tx.amount : 0;

    if (existingIdx !== undefined) {
      const g = groups[existingIdx];
      g.items.push(tx);
      g.inflow += addInflow;
      g.outflow += addOutflow;
    } else {
      indexByDate.set(dateKey, groups.length);
      groups.push({
        dateKey,
        label:
          dateKey === "Unknown"
            ? "Undated"
            : formatDayGroupLabel(dateKey, todayYmd, locale),
        inflow: addInflow,
        outflow: addOutflow,
        items: [tx],
      });
    }
  }

  return groups;
}

function formatShortRangeDay(ymd: string, locale = "en-IN"): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return ymd;
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(
    new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  );
}

/** Computes inclusive [startYmd, endYmd] bounds for a Home period relative to `todayYmd` (`offset` <= 0 for past periods). */
export function getHomePeriodDateRange(
  period: HomePeriod,
  todayYmd: string,
  offset = 0
): { startYmd: string; endYmd: string } {
  const safeOffset = Math.trunc(offset);
  if (period === "WEEK") {
    const endYmd = addDaysUtcYmd(todayYmd, safeOffset * 7);
    return {
      startYmd: addDaysUtcYmd(endYmd, -6),
      endYmd,
    };
  }
  if (period === "YEAR") {
    const year = Number(todayYmd.slice(0, 4)) + safeOffset;
    return {
      startYmd: `${year}-01-01`,
      endYmd: `${year}-12-31`,
    };
  }
  const month = shiftMonthKey(todayYmd.slice(0, 7), safeOffset);
  return {
    startYmd: `${month}-01`,
    endYmd: `${month}-31`,
  };
}

/** Filters date-stamped records (transactions, rewards) to the active Home period (`offset` <= 0 for past periods). */
export function filterByHomePeriod<T extends { date: string }>(
  items: T[],
  period: HomePeriod,
  todayYmd: string,
  offset = 0
): T[] {
  const { startYmd, endYmd } = getHomePeriodDateRange(period, todayYmd, offset);
  return items.filter((item) => item.date >= startYmd && item.date <= endYmd);
}

/** Returns a user-facing short phrase for a Home period ("Last 7 days", "December 2026", "2026", "2025"). */
export function getHomePeriodLabel(
  period: HomePeriod,
  todayYmd?: string,
  offset = 0
): string {
  const safeOffset = Math.trunc(offset);
  if (period === "WEEK") {
    if (safeOffset === 0 || !todayYmd) return "Last 7 days";
    const { startYmd, endYmd } = getHomePeriodDateRange(
      "WEEK",
      todayYmd,
      safeOffset
    );
    return `${formatShortRangeDay(startYmd)} – ${formatShortRangeDay(endYmd)}`;
  }
  if (period === "YEAR") {
    if (!todayYmd) return safeOffset === 0 ? "This year" : "Previous year";
    return String(Number(todayYmd.slice(0, 4)) + safeOffset);
  }
  if (!todayYmd) return safeOffset === 0 ? "This month" : "Previous month";
  return formatMonthLabel(shiftMonthKey(todayYmd.slice(0, 7), safeOffset));
}

export const CASH_ASSET_ID = "__CASH__";

/** Returns all transactions where `assetId` was either the source or destination account/card, newest first. */
export function getTransactionsForAsset(
  transactions: Transaction[],
  assetId: string
): Transaction[] {
  if (!assetId) return [];
  const matches =
    assetId === CASH_ASSET_ID
      ? (t: Transaction) => t.payment_mode === "CASH"
      : (t: Transaction) =>
          t.account_id === assetId || t.to_account_id === assetId;
  return transactions
    .filter(matches)
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (b.created_at || "").localeCompare(a.created_at || "")
    );
}

/** Computes inflow and outflow totals from the perspective of a specific card or bank account. */
export function computeAssetTransactionSummary(
  transactions: Transaction[],
  assetId: string
): { count: number; inflow: number; outflow: number } {
  let inflow = 0;
  let outflow = 0;

  if (assetId === CASH_ASSET_ID) {
    for (const tx of transactions) {
      if (tx.payment_mode !== "CASH") continue;
      if (tx.type === "INCOME") inflow += tx.amount;
      else if (tx.type === "EXPENSE" || tx.type === "RENT")
        outflow += tx.amount;
      else if (tx.type === "TRANSFER") outflow += tx.amount;
    }
    return { count: transactions.length, inflow, outflow };
  }

  for (const tx of transactions) {
    if (tx.type === "INCOME") {
      if (tx.account_id === assetId) inflow += tx.amount;
    } else if (tx.type === "EXPENSE" || tx.type === "RENT") {
      if (tx.account_id === assetId) {
        outflow += tx.amount;
      } else if (tx.to_account_id === assetId) {
        inflow +=
          tx.type === "RENT" && tx.base_rent_amount > 0
            ? tx.base_rent_amount
            : tx.amount;
      }
    } else if (tx.type === "TRANSFER") {
      if (tx.account_id === assetId && tx.to_account_id !== assetId) {
        outflow += tx.amount;
      } else if (tx.to_account_id === assetId && tx.account_id !== assetId) {
        inflow += tx.amount;
      }
    }
  }

  return { count: transactions.length, inflow, outflow };
}

export interface DebitAccountDelta {
  balance: number;
  inflow: number;
  outflow: number;
}

export interface BalanceDeltaPlan {
  cardDeltas: Map<string, number>;
  debitDeltas: Map<string, DebitAccountDelta>;
}

export function createEmptyBalanceDeltaPlan(): BalanceDeltaPlan {
  return { cardDeltas: new Map(), debitDeltas: new Map() };
}

function addCardDelta(plan: BalanceDeltaPlan, id: string, delta: number) {
  if (!id || delta === 0) return;
  const next = (plan.cardDeltas.get(id) ?? 0) + delta;
  if (Math.abs(next) < 1e-9) {
    plan.cardDeltas.delete(id);
  } else {
    plan.cardDeltas.set(id, next);
  }
}

function addDebitDelta(
  plan: BalanceDeltaPlan,
  id: string,
  balance: number,
  inflow: number,
  outflow: number
) {
  if (!id || (balance === 0 && inflow === 0 && outflow === 0)) return;
  const cur = plan.debitDeltas.get(id) ?? {
    balance: 0,
    inflow: 0,
    outflow: 0,
  };
  const next = {
    balance: cur.balance + balance,
    inflow: cur.inflow + inflow,
    outflow: cur.outflow + outflow,
  };
  if (
    Math.abs(next.balance) < 1e-9 &&
    Math.abs(next.inflow) < 1e-9 &&
    Math.abs(next.outflow) < 1e-9
  ) {
    plan.debitDeltas.delete(id);
  } else {
    plan.debitDeltas.set(id, next);
  }
}

/**
 * Accumulates card and bank balance deltas for a transaction in the given direction (+1 apply, -1 reverse).
 * Call twice on the same plan (-1 old, +1 new) when updating a transaction to compute exact net SQL deltas
 * without intermediate clamping or drift.
 */
export function collectTransactionBalanceDeltas(
  lookup: {
    hasCard: (id: string) => boolean;
    hasDebit: (id: string) => boolean;
  },
  tx: {
    type: TransactionType;
    amount: number;
    baseRentAmount?: number;
    paymentMode: PaymentMode;
    accountId: string;
    toAccountId?: string;
  },
  direction: 1 | -1,
  plan: BalanceDeltaPlan = createEmptyBalanceDeltaPlan()
): BalanceDeltaPlan {
  const safeAmt = Number.isFinite(tx.amount) ? Math.max(0, tx.amount) : 0;
  const amt = safeAmt * direction;
  if (amt === 0) return plan;

  if (tx.type === "TRANSFER") {
    if (tx.accountId) {
      if (lookup.hasDebit(tx.accountId)) {
        addDebitDelta(plan, tx.accountId, -amt, 0, amt);
      } else if (lookup.hasCard(tx.accountId)) {
        addCardDelta(plan, tx.accountId, amt);
      }
    }
    if (tx.toAccountId) {
      if (lookup.hasDebit(tx.toAccountId)) {
        addDebitDelta(plan, tx.toAccountId, amt, amt, 0);
      } else if (lookup.hasCard(tx.toAccountId)) {
        addCardDelta(plan, tx.toAccountId, -amt);
      }
    }
    return plan;
  }

  if (tx.accountId) {
    if (tx.paymentMode === "CREDIT_CARD") {
      if (lookup.hasCard(tx.accountId)) {
        const deltaUsed = tx.type === "INCOME" ? -amt : amt;
        addCardDelta(plan, tx.accountId, deltaUsed);
      }
    } else if (lookup.hasDebit(tx.accountId)) {
      const isInflow = tx.type === "INCOME";
      addDebitDelta(
        plan,
        tx.accountId,
        isInflow ? amt : -amt,
        isInflow ? amt : 0,
        isInflow ? 0 : amt
      );
    }
  }

  if (tx.type === "RENT" && tx.toAccountId) {
    const rawBase =
      tx.baseRentAmount && tx.baseRentAmount > 0
        ? tx.baseRentAmount
        : tx.amount;
    const creditBase = Number.isFinite(rawBase) ? Math.max(0, rawBase) : 0;
    const creditAmt = creditBase * direction;
    if (creditAmt !== 0) {
      if (lookup.hasDebit(tx.toAccountId)) {
        addDebitDelta(plan, tx.toAccountId, creditAmt, creditAmt, 0);
      } else if (lookup.hasCard(tx.toAccountId)) {
        addCardDelta(plan, tx.toAccountId, -creditAmt);
      }
    }
  }

  return plan;
}
