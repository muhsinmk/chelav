"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Handshake,
} from "lucide-react";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import {
  exportCashFlowToCSV,
  exportReportToPDF,
  exportTransactionsToCSV,
} from "@/lib/export";
import {
  buildPeriodReport,
  computeMonthlyBudgetProgress,
} from "@/lib/finance-logic";
import { formatCurrency, formatDate, todayISO } from "@/lib/utils";
import type { FinanceSnapshot, ReportPeriod } from "@/types/finance";
import { DatePicker } from "./ui/date-picker";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Select,
} from "./ui/primitives";
import { PageHero, useCommonActions } from "./ui/page-hero";
import { ReportsContentSkeleton } from "./ui/page-skeletons";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { useShell } from "./shell-context";
import { useOptionSwitchSkeleton } from "./ui/use-option-skeleton";

const PERIODS: ReportPeriod[] = [
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "YEARLY",
  "CUSTOM",
];

type ReportSection =
  "SUMMARY" | "SPENDING" | "BUDGETS" | "PEOPLE" | "CASH_FLOW";

const REPORT_SECTIONS: {
  id: ReportSection;
  label: string;
  description: string;
}[] = [
  {
    id: "SUMMARY",
    label: "Summary",
    description: "Income, outflow and savings",
  },
  {
    id: "SPENDING",
    label: "Spending",
    description: "Expense categories",
  },
  {
    id: "BUDGETS",
    label: "Budgets",
    description: "Limits and category progress",
  },
  {
    id: "PEOPLE",
    label: "People",
    description: "Money lent and borrowed",
  },
  {
    id: "CASH_FLOW",
    label: "Cash flow",
    description: "Transaction details",
  },
];

const PERIOD_LABELS: Record<ReportPeriod, { label: string; hint: string }> = {
  DAILY: { label: "Day", hint: "Daily totals" },
  WEEKLY: { label: "Week", hint: "Weekly totals" },
  MONTHLY: { label: "Month", hint: "Monthly totals" },
  YEARLY: { label: "Year", hint: "Yearly totals" },
  CUSTOM: { label: "Custom", hint: "Choose dates" },
};

function firstDayOfMonthISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

function currentMonthValue(): string {
  return todayISO().slice(0, 7);
}

export function ReportsView({ snapshot }: { snapshot: FinanceSnapshot }) {
  const [period, setPeriod] = useState<ReportPeriod>("MONTHLY");
  const [section, setSection] = useState<ReportSection>("SUMMARY");
  const [customStart, setCustomStart] = useState(firstDayOfMonthISO);
  const [customEnd, setCustomEnd] = useState(todayISO);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [budgetMonth, setBudgetMonth] = useState(currentMonthValue);
  const [pendingExport, setPendingExport] = useState<"pdf" | "csv" | null>(
    null
  );
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [cashFlowPage, setCashFlowPage] = useState(1);
  const [cashFlowPageSize, setCashFlowPageSize] = useState(10);

  const { categories: shellCategories } = useShell();
  const expenseMaster = useMemo(() => {
    const names = shellCategories
      .filter((c) => c.type === "EXPENSE")
      .map((c) => c.name);
    return names.length > 0 ? names : [...EXPENSE_CATEGORIES];
  }, [shellCategories]);

  const { isSwitching, triggerSwitch } = useOptionSwitchSkeleton(180);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(expenseMaster);
    set.add("Rent");
    for (const t of snapshot.transactions) {
      if (t.category) set.add(t.category);
    }
    return Array.from(set).sort();
  }, [expenseMaster, snapshot.transactions]);

  const common = useCommonActions();

  const report = useMemo(
    () =>
      buildPeriodReport(snapshot, period, new Date(), {
        startDate: customStart,
        endDate: customEnd,
        category: categoryFilter,
      }),
    [snapshot, period, customStart, customEnd, categoryFilter]
  );
  const budgetProgress = useMemo(() => {
    const [year, month] = budgetMonth.split("-").map(Number);
    const anchorDate = new Date(year, month - 1, 2, 12);
    return computeMonthlyBudgetProgress(
      snapshot.budgets,
      snapshot.transactions,
      anchorDate
    );
  }, [snapshot.budgets, snapshot.transactions, budgetMonth]);
  const budgetTotals = useMemo(
    () =>
      budgetProgress.reduce(
        (totals, budget) => ({
          limit: totals.limit + budget.monthlyLimit,
          spent: totals.spent + budget.spent,
          remaining: totals.remaining + Math.max(0, budget.remaining),
        }),
        { limit: 0, spent: 0, remaining: 0 }
      ),
    [budgetProgress]
  );
  const cashFlowTransactions = report.transactions.filter(
    (tx) => tx.type !== "TRANSFER"
  );
  const debtPersonSummary = useMemo(() => {
    const peopleMap = new Map(
      (snapshot.debtPeople ?? []).map((p) => [p.id, p])
    );
    const peopleByLower = new Map(
      (snapshot.debtPeople ?? []).map((p) => [p.name.trim().toLowerCase(), p])
    );

    const rowsMap = new Map<
      string,
      {
        key: string;
        name: string;
        relation: string;
        lentTotal: number;
        lentRemaining: number;
        borrowedTotal: number;
        borrowedRemaining: number;
        settledTotal: number;
        activeCount: number;
        totalCount: number;
      }
    >();

    for (const d of snapshot.debts) {
      const matched =
        (d.person_id ? peopleMap.get(d.person_id) : undefined) ??
        peopleByLower.get(d.person_name.trim().toLowerCase());
      const key = matched?.id ?? d.person_name.trim().toLowerCase();
      const current = rowsMap.get(key) ?? {
        key,
        name: matched?.name ?? d.person_name,
        relation: matched?.notes || matched?.relation || "",
        lentTotal: 0,
        lentRemaining: 0,
        borrowedTotal: 0,
        borrowedRemaining: 0,
        settledTotal: 0,
        activeCount: 0,
        totalCount: 0,
      };
      current.totalCount += 1;
      if (d.status !== "SETTLED") current.activeCount += 1;
      current.settledTotal += d.settled_amount;
      if (d.direction === "LENT") {
        current.lentTotal += d.total_amount;
        current.lentRemaining += d.remaining_amount;
      } else {
        current.borrowedTotal += d.total_amount;
        current.borrowedRemaining += d.remaining_amount;
      }
      rowsMap.set(key, current);
    }

    const rows = Array.from(rowsMap.values()).sort(
      (a, b) =>
        Math.abs(b.lentRemaining - b.borrowedRemaining) -
          Math.abs(a.lentRemaining - a.borrowedRemaining) ||
        a.name.localeCompare(b.name)
    );
    const totalOwedToYou = rows.reduce((s, r) => s + r.lentRemaining, 0);
    const totalYouOwe = rows.reduce((s, r) => s + r.borrowedRemaining, 0);
    const totalSettled = rows.reduce((s, r) => s + r.settledTotal, 0);

    return {
      rows,
      totalOwedToYou,
      totalYouOwe,
      totalSettled,
      netPosition: totalOwedToYou - totalYouOwe,
    };
  }, [snapshot.debts, snapshot.debtPeople]);
  const cashFlowPageCount = Math.max(
    1,
    Math.ceil(cashFlowTransactions.length / cashFlowPageSize)
  );
  const currentCashFlowPage = Math.min(cashFlowPage, cashFlowPageCount);
  const pagedCashFlowTransactions = cashFlowTransactions.slice(
    (currentCashFlowPage - 1) * cashFlowPageSize,
    currentCashFlowPage * cashFlowPageSize
  );

  return (
    <div className="space-y-6">
      {section !== "PEOPLE" && section !== "BUDGETS" && (
        <section aria-label="Reporting period" className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Reporting period
              </h2>
              <p className="text-xs text-muted-foreground">
                Choose how you want to view your finances.
              </p>
            </div>
            {period === "CUSTOM" && (
              <Badge tone="neutral" className="shrink-0">
                {customStart} – {customEnd}
              </Badge>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={period === p}
                onClick={() =>
                  triggerSwitch(() => {
                    setPeriod(p);
                    setCashFlowPage(1);
                  })
                }
                className={`flex min-h-[66px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl border px-2 py-2 text-center transition-all ${
                  period === p
                    ? "border-brand-500/50 bg-brand-500/12 text-brand-500 shadow-sm dark:text-brand-300"
                    : "border-border/70 bg-background/45 text-muted-foreground hover:border-foreground/20 hover:bg-accent/50 hover:text-foreground"
                }`}
              >
                <span className="text-xs font-semibold">
                  {PERIOD_LABELS[p].label}
                </span>
                <span className="text-[10px] leading-tight opacity-80">
                  {PERIOD_LABELS[p].hint}
                </span>
              </button>
            ))}
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {period === "CUSTOM" && (
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                <DatePicker
                  className="w-full min-w-0"
                  value={customStart}
                  onChange={(v) =>
                    triggerSwitch(() => {
                      setCustomStart(v);
                      setCashFlowPage(1);
                    })
                  }
                />
                <span className="hidden text-[11px] text-muted-foreground sm:inline">
                  through
                </span>
                <DatePicker
                  className="w-full min-w-0"
                  value={customEnd}
                  onChange={(v) =>
                    triggerSwitch(() => {
                      setCustomEnd(v);
                      setCashFlowPage(1);
                    })
                  }
                />
              </div>
            )}
            <Select
              className={`w-full ${period !== "CUSTOM" ? "sm:col-start-2 sm:justify-self-end sm:max-w-sm" : ""}`}
              value={categoryFilter}
              aria-label="Filter report by expense category"
              onChange={(e) => {
                const next = e.target.value;
                triggerSwitch(() => {
                  setCategoryFilter(next);
                  setCashFlowPage(1);
                });
              }}
            >
              <option value="ALL">All Categories</option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>
        </section>
      )}

      <nav
        aria-label="Report sections"
        className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5"
      >
        {REPORT_SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={section === item.id}
            onClick={() => {
              setSection(item.id);
              setCashFlowPage(1);
            }}
            className={`flex min-h-[74px] min-w-0 flex-col justify-center rounded-2xl border px-3 py-2.5 text-left transition-colors ${
              section === item.id
                ? "border-brand-500/45 bg-brand-500/10 text-foreground"
                : "border-border/70 bg-background/35 text-muted-foreground hover:bg-accent/50 hover:text-foreground"
            }`}
          >
            <span className="text-xs font-semibold">{item.label}</span>
            <span className="mt-0.5 text-[10px] leading-snug opacity-80">
              {item.description}
            </span>
          </button>
        ))}
      </nav>

      {isSwitching ? (
        <ReportsContentSkeleton />
      ) : (
        <div id="report-section-panel" className="space-y-5">
          {section !== "PEOPLE" && section !== "BUDGETS" && (
            <PageHero
              label={`Net savings · ${report.savingsRatePct.toFixed(1)}%`}
              value={report.netSavings}
              note={`${report.startDate} to ${report.endDate}`}
              stats={[
                {
                  label: "Income",
                  value: report.totalIncome,
                  tone: "positive",
                },
                {
                  label: "Outflow",
                  value: report.totalOutflow,
                  tone: "negative",
                },
              ]}
              actions={[
                {
                  label: "Export PDF",
                  icon: FileText,
                  primary: true,
                  onClick: () => {
                    setExportError(null);
                    setPendingExport("pdf");
                  },
                },
                {
                  label: "CSV",
                  icon: Download,
                  onClick: () => {
                    setExportError(null);
                    setPendingExport("csv");
                  },
                },
                common.expense,
                common.more,
              ]}
            />
          )}

          {section === "SUMMARY" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-muted-foreground">
                    Rent & Bank Fees Paid
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold tabular-nums text-amber-500">
                    {formatCurrency(report.totalRentAndBankFees)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    On {formatCurrency(report.totalRentBase)} base rent
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-muted-foreground">
                    Cashback & Gift Cards Saved
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold tabular-nums text-emerald-500">
                    {formatCurrency(report.totalCashbackSaved)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Net Outflow: {formatCurrency(report.netEffectiveOutflow)}
                  </p>
                </CardContent>
              </Card>
            </div>
          )}

          {section === "SPENDING" && (
            <Card>
              <CardHeader>
                <CardTitle>Top Expense Categories ({period})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {report.topCategories.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No expenses recorded in this period.
                  </p>
                ) : (
                  report.topCategories.map((c) => (
                    <div key={c.category} className="space-y-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                        <span className="min-w-0 truncate font-medium">
                          {c.category}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {formatCurrency(c.amount)} ({c.sharePct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-brand-500"
                          style={{ width: `${Math.min(100, c.sharePct)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}

          {section === "BUDGETS" && (
            <Card>
              <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <CardTitle>Monthly budget report</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Compare spending with each category limit for the selected
                    month.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <span>Month</span>
                  <input
                    aria-label="Budget report month"
                    type="month"
                    value={budgetMonth}
                    max={currentMonthValue()}
                    onChange={(event) => setBudgetMonth(event.target.value)}
                    className="h-10 rounded-xl border border-border/70 bg-background px-3 text-sm text-foreground shadow-sm outline-none transition-colors focus-visible:border-brand-500/70"
                  />
                </label>
              </CardHeader>
              <CardContent className="space-y-4">
                {budgetProgress.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border p-6 text-center">
                    <p className="text-sm font-semibold">
                      No budgets to report yet
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Add category limits to see monthly progress here.
                    </p>
                    <Link
                      href="/budgets"
                      className="mt-3 inline-flex rounded-full border border-border px-4 py-2 text-xs font-semibold text-brand-400 transition-colors hover:bg-accent"
                    >
                      Set up budgets
                    </Link>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      {[
                        { label: "Total budget", value: budgetTotals.limit },
                        { label: "Spent", value: budgetTotals.spent },
                        { label: "Remaining", value: budgetTotals.remaining },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="rounded-2xl border border-border/60 bg-background/45 p-3.5"
                        >
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {item.label}
                          </p>
                          <p className="mt-1 text-base font-bold tabular-nums sm:text-lg">
                            {formatCurrency(item.value)}
                          </p>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-3">
                      {budgetProgress.map((budget) => {
                        const overBy = Math.max(0, -budget.remaining);
                        return (
                          <div
                            key={budget.id}
                            className="rounded-2xl border border-border/60 bg-background/35 p-3.5 sm:p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="truncate text-sm font-semibold">
                                  {budget.category}
                                </h3>
                                <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                                  {formatCurrency(budget.spent)} spent of{" "}
                                  {formatCurrency(budget.monthlyLimit)}
                                </p>
                              </div>
                              <Badge
                                tone={
                                  budget.status === "OVER"
                                    ? "danger"
                                    : budget.status === "WARN"
                                      ? "warning"
                                      : "success"
                                }
                              >
                                {budget.status === "OVER"
                                  ? `Over by ${formatCurrency(overBy)}`
                                  : budget.status === "WARN"
                                    ? `${budget.utilizationPct.toFixed(0)}% used`
                                    : `${budget.utilizationPct.toFixed(0)}% used`}
                              </Badge>
                            </div>
                            <div
                              className="mt-3 h-2.5 overflow-hidden rounded-full bg-secondary"
                              role="progressbar"
                              aria-label={`${budget.category} budget usage`}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={Math.min(
                                100,
                                Math.round(budget.utilizationPct)
                              )}
                            >
                              <div
                                className={`h-full rounded-full ${budget.status === "OVER" ? "bg-rose-500" : budget.status === "WARN" ? "bg-amber-500" : "bg-emerald-500"}`}
                                style={{
                                  width: `${Math.min(100, Math.max(0, budget.utilizationPct))}%`,
                                }}
                              />
                            </div>
                            <p className="mt-1.5 text-[11px] text-muted-foreground">
                              {budget.remaining >= 0
                                ? `${formatCurrency(budget.remaining)} remaining`
                                : `${formatCurrency(overBy)} over the limit`}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {section === "PEOPLE" && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div className="space-y-1">
                  <CardTitle className="flex items-center gap-2">
                    <Handshake className="h-4 w-4 text-brand-400" />
                    <span>Personal Debts by Person</span>
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Person-wise lent, borrowed, and settled totals from Person
                    Master.
                  </p>
                </div>
                <Link
                  href="/debts"
                  className="shrink-0 rounded-lg border border-border/70 px-3 py-1.5 text-xs font-medium text-brand-400 transition-colors hover:bg-accent"
                >
                  Manage Debts
                </Link>
              </CardHeader>
              <CardContent className="space-y-4">
                {debtPersonSummary.rows.length === 0 ? (
                  <p className="py-5 text-center text-xs text-muted-foreground">
                    No personal debt records yet. Add contacts in Personal Debts
                    to see person-wise summaries here.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className="rounded-xl border border-border/60 bg-background/45 p-3">
                        <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">
                          Owed to you
                        </span>
                        <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-500 sm:text-base">
                          {formatCurrency(debtPersonSummary.totalOwedToYou)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/60 bg-background/45 p-3">
                        <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">
                          You owe
                        </span>
                        <p className="mt-0.5 text-sm font-bold tabular-nums text-rose-500 sm:text-base">
                          {formatCurrency(debtPersonSummary.totalYouOwe)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/60 bg-background/45 p-3">
                        <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">
                          Settled
                        </span>
                        <p className="mt-0.5 text-sm font-bold tabular-nums text-foreground sm:text-base">
                          {formatCurrency(debtPersonSummary.totalSettled)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/60 bg-background/45 p-3">
                        <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">
                          Net Position
                        </span>
                        <p
                          className={`mt-0.5 text-sm font-bold tabular-nums sm:text-base ${
                            debtPersonSummary.netPosition >= 0
                              ? "text-emerald-500"
                              : "text-rose-500"
                          }`}
                        >
                          {formatCurrency(debtPersonSummary.netPosition)}
                        </p>
                      </div>
                    </div>

                    <div className="divide-y divide-border/50 rounded-2xl border border-border/60 bg-background/35">
                      {debtPersonSummary.rows.map((row) => {
                        const net = row.lentRemaining - row.borrowedRemaining;
                        return (
                          <div
                            key={row.key}
                            className="flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-sm font-semibold text-foreground">
                                  {row.name}
                                </span>
                                {row.relation && (
                                  <Badge tone="neutral">{row.relation}</Badge>
                                )}
                                <span className="text-[11px] text-muted-foreground">
                                  {row.activeCount > 0
                                    ? `${row.activeCount} active · ${row.totalCount} total`
                                    : `${row.totalCount} settled`}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                                Lent {formatCurrency(row.lentTotal)} · Borrowed{" "}
                                {formatCurrency(row.borrowedTotal)} · Settled{" "}
                                {formatCurrency(row.settledTotal)}
                              </p>
                            </div>
                            <Badge
                              className="self-start sm:self-center"
                              tone={
                                net > 0
                                  ? "success"
                                  : net < 0
                                    ? "danger"
                                    : "neutral"
                              }
                            >
                              {net > 0
                                ? `+${formatCurrency(net)} owed`
                                : net < 0
                                  ? `${formatCurrency(Math.abs(net))} you owe`
                                  : "Settled"}
                            </Badge>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {section === "CASH_FLOW" && (
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="space-y-1">
                  <CardTitle>Detailed Cash Flow</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    See how much came in and went out for each transaction in
                    this period.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    exportCashFlowToCSV(
                      cashFlowTransactions,
                      `chelav-cash-flow-${period.toLowerCase()}.csv`
                    )
                  }
                  disabled={cashFlowTransactions.length === 0}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
                  aria-label="Export detailed cash flow to CSV"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              </CardHeader>
              <CardContent>
                {cashFlowTransactions.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No transactions recorded in this period.
                  </p>
                ) : (
                  <div className="app-scroll overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead>
                        <tr className="border-b text-muted-foreground">
                          <th className="w-12 px-2 py-2 font-medium">S.No</th>
                          <th className="px-2 py-2 font-medium">Date</th>
                          <th className="px-2 py-2 font-medium">Details</th>
                          <th className="px-2 py-2 font-medium">Account</th>
                          <th className="px-2 py-2 text-right font-medium">
                            Came In
                          </th>
                          <th className="px-2 py-2 text-right font-medium">
                            Went Out
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedCashFlowTransactions.map((tx, index) => {
                          const cameIn = tx.type === "INCOME" ? tx.amount : 0;
                          const wentOut =
                            tx.type === "EXPENSE" || tx.type === "RENT"
                              ? tx.amount
                              : 0;
                          return (
                            <tr key={tx.id} className="border-b last:border-0">
                              <td className="px-2 py-3 tabular-nums text-muted-foreground">
                                {(currentCashFlowPage - 1) * cashFlowPageSize +
                                  index +
                                  1}
                              </td>
                              <td className="whitespace-nowrap px-2 py-3 text-muted-foreground">
                                {formatDate(tx.date)}
                              </td>
                              <td className="px-2 py-3">
                                <div className="font-medium">
                                  {tx.category || "Uncategorized"}
                                </div>
                                {tx.notes && (
                                  <div className="mt-0.5 text-muted-foreground">
                                    {tx.notes}
                                  </div>
                                )}
                              </td>
                              <td className="px-2 py-3 text-muted-foreground">
                                {tx.account_name || "—"}
                              </td>
                              <td className="whitespace-nowrap px-2 py-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                                {cameIn > 0 ? formatCurrency(cameIn) : "—"}
                              </td>
                              <td className="whitespace-nowrap px-2 py-3 text-right tabular-nums text-rose-600 dark:text-rose-400">
                                {wentOut > 0 ? formatCurrency(wentOut) : "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {cashFlowTransactions.length > 0 && (
                  <div className="mt-4 flex flex-col gap-3 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>
                        Showing{" "}
                        {(currentCashFlowPage - 1) * cashFlowPageSize + 1}–
                        {Math.min(
                          currentCashFlowPage * cashFlowPageSize,
                          cashFlowTransactions.length
                        )}{" "}
                        of {cashFlowTransactions.length}
                      </span>
                      <Select
                        aria-label="Rows per page"
                        className="h-8 w-20"
                        value={String(cashFlowPageSize)}
                        onChange={(event) => {
                          setCashFlowPageSize(Number(event.target.value));
                          setCashFlowPage(1);
                        }}
                      >
                        <option value="10">10</option>
                        <option value="25">25</option>
                        <option value="50">50</option>
                      </Select>
                      <span>per page</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 sm:justify-end">
                      <button
                        type="button"
                        onClick={() => setCashFlowPage(currentCashFlowPage - 1)}
                        disabled={currentCashFlowPage <= 1}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Previous
                      </button>
                      <span className="min-w-16 text-center text-xs tabular-nums text-muted-foreground">
                        Page {currentCashFlowPage} of {cashFlowPageCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCashFlowPage(currentCashFlowPage + 1)}
                        disabled={currentCashFlowPage >= cashFlowPageCount}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
                      >
                        Next
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {pendingExport && (
        <ConfirmDialog
          open
          tone="brand"
          icon={pendingExport === "pdf" ? FileText : Download}
          title={
            pendingExport === "pdf"
              ? "Export PDF report?"
              : "Export report transactions to CSV?"
          }
          description={
            pendingExport === "pdf"
              ? `Download the ${period.toLowerCase()} PDF report (${report.startDate} to ${report.endDate}) covering ${report.transactions.length} transaction(s)?`
              : `Download "chelav-${period.toLowerCase()}.csv" containing ${report.transactions.length} transaction(s) from ${report.startDate} to ${report.endDate}?`
          }
          confirmLabel={pendingExport === "pdf" ? "Export PDF" : "Export CSV"}
          pendingLabel="Exporting..."
          isPending={isExporting}
          error={exportError}
          onCancel={() => {
            if (!isExporting) setPendingExport(null);
          }}
          onConfirm={async () => {
            setExportError(null);
            setIsExporting(true);
            try {
              if (pendingExport === "pdf") {
                await exportReportToPDF(report, debtPersonSummary.rows);
              } else {
                exportTransactionsToCSV(
                  report.transactions,
                  `chelav-${period.toLowerCase()}.csv`
                );
              }
              setPendingExport(null);
            } catch (err) {
              setExportError(
                err instanceof Error ? err.message : "Failed to generate export"
              );
            } finally {
              setIsExporting(false);
            }
          }}
        />
      )}
    </div>
  );
}
