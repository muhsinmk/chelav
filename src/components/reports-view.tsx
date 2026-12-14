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
import { buildPeriodReport } from "@/lib/finance-logic";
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

function firstDayOfMonthISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

export function ReportsView({ snapshot }: { snapshot: FinanceSnapshot }) {
  const [period, setPeriod] = useState<ReportPeriod>("MONTHLY");
  const [customStart, setCustomStart] = useState(firstDayOfMonthISO);
  const [customEnd, setCustomEnd] = useState(todayISO);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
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
      <div className="flex flex-col items-center gap-3">
        <div className="app-scroll glass inline-flex max-w-full gap-1 overflow-x-auto rounded-full p-1">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() =>
                triggerSwitch(() => {
                  setPeriod(p);
                  setCashFlowPage(1);
                })
              }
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
              onChange={(v) =>
                triggerSwitch(() => {
                  setCustomStart(v);
                  setCashFlowPage(1);
                })
              }
            />
            <span className="hidden text-xs text-muted-foreground sm:inline">
              to
            </span>
            <DatePicker
              className="w-full sm:w-40"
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
          className="w-full max-w-md"
          value={categoryFilter}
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

          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div className="space-y-1">
                <CardTitle>Detailed Cash Flow</CardTitle>
                <p className="text-xs text-muted-foreground">
                  See how much came in and went out for each transaction in this
                  period.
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
                      Showing {(currentCashFlowPage - 1) * cashFlowPageSize + 1}
                      –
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
        </>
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
