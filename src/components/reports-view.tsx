"use client";

import { useMemo, useState, useTransition } from "react";
import { Download, FileText, Plus, Trash2 } from "lucide-react";
import { deleteRecordAction, upsertBudgetAction } from "@/app/actions/finance";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { exportReportToPDF, exportTransactionsToCSV } from "@/lib/export";
import {
  buildPeriodReport,
  computeMonthlyBudgetProgress,
} from "@/lib/finance-logic";
import { formatCurrency, todayISO } from "@/lib/utils";
import type { FinanceSnapshot, ReportPeriod } from "@/types/finance";
import { DatePicker } from "./ui/date-picker";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Select,
} from "./ui/primitives";

const PERIODS: ReportPeriod[] = [
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "YEARLY",
  "CUSTOM",
];

function firstDayOfMonthISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

export function ReportsView({ snapshot }: { snapshot: FinanceSnapshot }) {
  const [period, setPeriod] = useState<ReportPeriod>("MONTHLY");
  const [customStart, setCustomStart] = useState(firstDayOfMonthISO);
  const [customEnd, setCustomEnd] = useState(todayISO);
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  const [budgetCat, setBudgetCat] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [budgetLimit, setBudgetLimit] = useState("");
  const [isPending, startTransition] = useTransition();

  const availableCategories = useMemo(() => {
    const set = new Set<string>(EXPENSE_CATEGORIES);
    set.add("Rent");
    for (const t of snapshot.transactions) {
      if (t.category) set.add(t.category);
    }
    return Array.from(set).sort();
  }, [snapshot.transactions]);

  const report = useMemo(
    () =>
      buildPeriodReport(snapshot, period, new Date(), {
        startDate: customStart,
        endDate: customEnd,
        category: categoryFilter,
      }),
    [snapshot, period, customStart, customEnd, categoryFilter]
  );

  const budgetProgress = useMemo(
    () => computeMonthlyBudgetProgress(snapshot.budgets, snapshot.transactions),
    [snapshot.budgets, snapshot.transactions]
  );

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      await upsertBudgetAction({
        category: budgetCat,
        monthly_limit: Number(budgetLimit),
      });
      setBudgetLimit("");
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="app-scroll inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-border/80 bg-muted/60 p-1">
            {PERIODS.map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                  period === p
                    ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/20"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                }`}
              >
                {p.charAt(0) + p.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          {period === "CUSTOM" && (
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
              <DatePicker
                className="w-full sm:w-40"
                value={customStart}
                onChange={setCustomStart}
              />
              <span className="hidden text-xs text-muted-foreground sm:inline">
                to
              </span>
              <DatePicker
                className="w-full sm:w-40"
                value={customEnd}
                onChange={setCustomEnd}
              />
            </div>
          )}

          <Select
            className="w-full sm:w-44"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="ALL">All Categories</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              exportTransactionsToCSV(
                report.transactions,
                `finledger-${period.toLowerCase()}.csv`
              )
            }
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </Button>
          <Button size="sm" onClick={() => exportReportToPDF(report)}>
            <FileText className="h-3.5 w-3.5" /> Export PDF
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-muted-foreground">
              Net Savings ({report.savingsRatePct.toFixed(1)}%)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums">
              {formatCurrency(report.netSavings)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {report.startDate} to {report.endDate}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-muted-foreground">
              Income vs. Outflow
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-bold tabular-nums text-emerald-500">
              +{formatCurrency(report.totalIncome)}
            </p>
            <p className="text-sm font-semibold tabular-nums text-rose-500">
              -{formatCurrency(report.totalOutflow)}
            </p>
          </CardContent>
        </Card>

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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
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
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{c.category}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {formatCurrency(c.amount)} ({c.sharePct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${Math.min(100, c.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Monthly Category Budgets</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={handleSaveBudget}
              className="flex flex-wrap items-center gap-2"
            >
              <Select
                className="flex-1 min-w-[150px]"
                value={budgetCat}
                onChange={(e) => setBudgetCat(e.target.value)}
              >
                {availableCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
              <Input
                type="number"
                step="0.01"
                placeholder="Monthly Limit"
                className="w-36"
                value={budgetLimit}
                onChange={(e) => setBudgetLimit(e.target.value)}
                required
              />
              <Button type="submit" size="sm" disabled={isPending}>
                <Plus className="h-3.5 w-3.5" /> Set
              </Button>
            </form>

            {budgetProgress.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                No monthly category budgets configured yet.
              </p>
            ) : (
              <div className="space-y-3">
                {budgetProgress.map((b) => (
                  <div key={b.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{b.category}</span>
                        <Badge
                          tone={
                            b.status === "OVER"
                              ? "danger"
                              : b.status === "WARN"
                                ? "warning"
                                : "success"
                          }
                        >
                          {b.utilizationPct.toFixed(0)}%
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums text-muted-foreground">
                          {formatCurrency(b.spent)} /{" "}
                          {formatCurrency(b.monthlyLimit)}
                        </span>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              await deleteRecordAction("Budgets", b.id);
                            })
                          }
                          className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          title="Delete budget"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className={`h-full rounded-full ${
                          b.status === "OVER"
                            ? "bg-rose-500"
                            : b.status === "WARN"
                              ? "bg-amber-500"
                              : "bg-emerald-500"
                        }`}
                        style={{
                          width: `${Math.min(100, b.utilizationPct)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
