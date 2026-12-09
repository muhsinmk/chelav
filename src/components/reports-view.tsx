"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { Check, Download, FileText, Plus, Trash2, X } from "lucide-react";
import {
  addCategoryAction,
  deleteRecordAction,
  upsertBudgetAction,
} from "@/app/actions/finance";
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

function firstDayOfMonthISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

export function ReportsView({ snapshot }: { snapshot: FinanceSnapshot }) {
  const [period, setPeriod] = useState<ReportPeriod>("MONTHLY");
  const [customStart, setCustomStart] = useState(firstDayOfMonthISO);
  const [customEnd, setCustomEnd] = useState(todayISO);
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  const { categories: shellCategories } = useShell();
  const expenseMaster = useMemo(() => {
    const names = shellCategories
      .filter((c) => c.type === "EXPENSE")
      .map((c) => c.name);
    return names.length > 0 ? names : [...EXPENSE_CATEGORIES];
  }, [shellCategories]);

  const [budgetCat, setBudgetCat] = useState<string>(
    expenseMaster[0] ?? EXPENSE_CATEGORIES[0]
  );
  const [budgetLimit, setBudgetLimit] = useState("");
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [catError, setCatError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    id: string;
    category: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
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
      <div className="flex flex-col items-center gap-3">
        <div className="app-scroll glass inline-flex max-w-full gap-1 overflow-x-auto rounded-full p-1">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => triggerSwitch(() => setPeriod(p))}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                period === p
                  ? "btn-red"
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
              onChange={(v) => triggerSwitch(() => setCustomStart(v))}
            />
            <span className="hidden text-xs text-muted-foreground sm:inline">
              to
            </span>
            <DatePicker
              className="w-full sm:w-40"
              value={customEnd}
              onChange={(v) => triggerSwitch(() => setCustomEnd(v))}
            />
          </div>
        )}

        <Select
          className="w-full max-w-md"
          value={categoryFilter}
          onChange={(e) => {
            const next = e.target.value;
            triggerSwitch(() => setCategoryFilter(next));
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

      {isSwitching ? (
        <ReportsContentSkeleton />
      ) : (
        <>
          <PageHero
            label={`Net savings · ${report.savingsRatePct.toFixed(1)}%`}
            value={report.netSavings}
            note={`${report.startDate} to ${report.endDate}`}
            stats={[
              { label: "Income", value: report.totalIncome, tone: "positive" },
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
                onClick: () => void exportReportToPDF(report),
              },
              {
                label: "CSV",
                icon: Download,
                onClick: () =>
                  exportTransactionsToCSV(
                    report.transactions,
                    `chelav-${period.toLowerCase()}.csv`
                  ),
              },
              common.expense,
              common.more,
            ]}
          />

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
                          className="h-full rounded-full bg-brand-500"
                          style={{ width: `${Math.min(100, c.sharePct)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle>Monthly Category Budgets</CardTitle>
                <div className="flex items-center gap-3">
                  <Link
                    href="/budgets"
                    className="text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    Open Budgets
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingCat((v) => !v);
                      setCatError(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand-400 hover:text-brand-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{addingCat ? "Close" : "Add category"}</span>
                  </button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {addingCat && (
                  <div className="space-y-1.5 rounded-2xl border border-border/70 bg-background/40 p-3">
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="New expense category name"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        maxLength={60}
                      />
                      <Button
                        type="button"
                        size="icon"
                        disabled={isPending || !newCatName.trim()}
                        onClick={() => {
                          const trimmed = newCatName.trim();
                          if (!trimmed) return;
                          setCatError(null);
                          startTransition(async () => {
                            try {
                              const res = await addCategoryAction({
                                type: "EXPENSE",
                                name: trimmed,
                              });
                              setBudgetCat(res.category.name);
                              setNewCatName("");
                              setAddingCat(false);
                            } catch (err) {
                              setCatError(
                                err instanceof Error
                                  ? err.message
                                  : "Could not add category."
                              );
                            }
                          });
                        }}
                        title="Save category"
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        onClick={() => {
                          setAddingCat(false);
                          setCatError(null);
                        }}
                        title="Cancel"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    {catError && (
                      <p className="text-xs text-destructive">{catError}</p>
                    )}
                  </div>
                )}
                <form
                  onSubmit={handleSaveBudget}
                  className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center"
                >
                  <Select
                    className="w-full sm:flex-1 sm:min-w-[150px]"
                    value={budgetCat}
                    onChange={(e) => setBudgetCat(e.target.value)}
                  >
                    {budgetCat && !availableCategories.includes(budgetCat) && (
                      <option value={budgetCat}>{budgetCat}</option>
                    )}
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
                    className="w-full sm:w-36"
                    value={budgetLimit}
                    onChange={(e) => setBudgetLimit(e.target.value)}
                    required
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="w-full sm:w-auto"
                    disabled={isPending}
                  >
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
                                setPendingDelete({
                                  id: b.id,
                                  category: b.category,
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
        </>
      )}

      {pendingDelete && (
        <ConfirmDialog
          open
          title={`Delete "${pendingDelete.category}" budget?`}
          description="This monthly spending limit will be removed."
          isPending={isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const target = pendingDelete;
            startTransition(async () => {
              await deleteRecordAction("Budgets", target.id);
              setPendingDelete(null);
            });
          }}
        />
      )}
    </div>
  );
}
