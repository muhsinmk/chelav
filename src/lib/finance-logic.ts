import type {
  Budget,
  CreditCard,
  DebitAccount,
  FinanceSnapshot,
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
    if (loan.status !== "ACTIVE" || !loan.next_emi_date) continue;
    const d = parseLocalYmd(loan.next_emi_date);
    if (!d) continue;
    const daysLeft = diffDaysFromToday(d, refDate);
    if (daysLeft >= 0 && daysLeft <= 7) {
      items.push({
        id: loan.id,
        title: `${loan.loan_name} EMI`,
        kind: "EMI",
        amount: loan.monthly_emi,
        dueDate: loan.next_emi_date,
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
      payment_mode,
      account_name: accountIdx !== -1 ? (cells[accountIdx] ?? "") : "",
      tags: tagsIdx !== -1 ? (cells[tagsIdx] ?? "") : "",
      notes: notesIdx !== -1 ? (cells[notesIdx] ?? "") : "",
    });
  }

  return { rows, errors };
}
