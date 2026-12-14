"use client";

import Link from "next/link";
import {
  Fragment,
  useMemo,
  useOptimistic,
  useState,
  useTransition,
} from "react";
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import {
  deleteRecordAction,
  importTransactionsAction,
} from "@/app/actions/finance";
import { exportTransactionsToCSV } from "@/lib/export";
import {
  formatMonthLabel,
  formatPaymentModeLabel,
  groupTransactionsByDay,
  listAvailableMonths,
  parseTransactionsCsv,
  shiftMonthKey,
  type ParsedCsvTransaction,
  type TransactionDayGroup,
} from "@/lib/finance-logic";
import {
  formatCurrency,
  formatDate,
  getTransactionAmountClass,
  todayISO,
} from "@/lib/utils";
import { formatRentPlatformLabel } from "@/lib/rent-platforms";
import type { CreditCard, DebitAccount, Transaction } from "@/types/finance";
import { useMergedPendingTransactions, useOfflineSync } from "./offline-sync";
import { TransactionRowContent } from "./home/recent-transactions";
import { TransactionFormModal } from "./quick-add-modal";
import { BankLogo } from "./ui/bank-logo";
import { CategoryIcon } from "./ui/category-icon";
import { CurrencyAmount } from "./ui/currency";
import { PaymentModeIcon } from "./ui/payment-mode-icon";
import { RentPlatformLogo } from "./ui/rent-platform-logo";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Select,
} from "./ui/primitives";
import { PageHero, useCommonActions } from "./ui/page-hero";
import { TransactionsResultsSkeleton } from "./ui/page-skeletons";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { ModalDialog } from "./ui/modal-dialog";
import { useShell } from "./shell-context";
import { useOptionSwitchSkeleton } from "./ui/use-option-skeleton";
import { useTimeFormat } from "./ui/time-format-store";

const INITIAL_PREVIEW_LIMIT = 15;

export function TransactionsView({
  transactions,
  creditCards,
  debitAccounts,
}: {
  transactions: Transaction[];
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
}) {
  const todayYmd = todayISO();
  const currentMonthKey = todayYmd.slice(0, 7);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [monthFilter, setMonthFilter] = useState(currentMonthKey);
  const [timeFormat] = useTimeFormat();
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [csvPreview, setCsvPreview] = useState<{
    rows: ParsedCsvTransaction[];
    errors: string[];
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmExport, setConfirmExport] = useState(false);
  const [confirmImport, setConfirmImport] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Transaction | null>(null);
  const [isPending, startTransition] = useTransition();
  const { isSwitching, triggerSwitch } = useOptionSwitchSkeleton(160);
  const [optimisticTransactions, removeOptimisticTx] = useOptimistic(
    transactions,
    (state: Transaction[], deletedId: string) =>
      state.filter((t) => t.id !== deletedId)
  );
  const { discardPendingItem } = useOfflineSync();
  const mergedTransactions = useMergedPendingTransactions(
    optimisticTransactions,
    creditCards,
    debitAccounts
  );

  const cardById = useMemo(
    () => new Map(creditCards.map((c) => [c.id, c])),
    [creditCards]
  );
  const accountById = useMemo(
    () => new Map(debitAccounts.map((a) => [a.id, a])),
    [debitAccounts]
  );

  const renderTxBankLogo = (tx: Transaction) => {
    const linkedCard = cardById.get(tx.account_id);
    const linkedAcc = accountById.get(tx.account_id);
    if (!linkedCard && !linkedAcc && !tx.account_name) return null;
    return (
      <BankLogo
        logoKey={linkedCard?.logo_key ?? linkedAcc?.logo_key}
        hint={
          linkedCard
            ? `${linkedCard.issuer} ${linkedCard.card_name}`
            : linkedAcc
              ? `${linkedAcc.bank_name} ${linkedAcc.account_name}`
              : tx.account_name
        }
        kind={tx.payment_mode === "CREDIT_CARD" || linkedCard ? "card" : "bank"}
        size="xs"
        className="h-4 w-7 rounded"
      />
    );
  };

  const common = useCommonActions();
  const { categories: masterCategories } = useShell();
  const [openId, setOpenId] = useState<string | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>(masterCategories.map((c) => c.name));
    for (const t of mergedTransactions) {
      if (t.category) set.add(t.category);
    }
    return Array.from(set).sort();
  }, [masterCategories, mergedTransactions]);

  const availableMonths = useMemo(() => {
    const base = listAvailableMonths(mergedTransactions, currentMonthKey);
    if (monthFilter && !base.includes(monthFilter)) {
      return [...base, monthFilter].sort((a, b) => b.localeCompare(a));
    }
    return base;
  }, [mergedTransactions, currentMonthKey, monthFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...mergedTransactions]
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          (b.created_at || "").localeCompare(a.created_at || "")
      )
      .filter((t) => {
        if (monthFilter && !t.date.startsWith(monthFilter)) return false;
        if (typeFilter !== "ALL" && t.type !== typeFilter) return false;
        if (categoryFilter !== "ALL" && t.category !== categoryFilter)
          return false;
        if (!q) return true;
        return (
          t.category.toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q) ||
          t.tags.toLowerCase().includes(q) ||
          t.account_name.toLowerCase().includes(q) ||
          (t.rent_platform || "").toLowerCase().includes(q) ||
          formatRentPlatformLabel(t.rent_platform).toLowerCase().includes(q) ||
          t.payment_mode.toLowerCase().includes(q) ||
          formatPaymentModeLabel(t.payment_mode).toLowerCase().includes(q)
        );
      });
  }, [mergedTransactions, query, monthFilter, typeFilter, categoryFilter]);

  const visibleTransactions = useMemo(
    () =>
      filtered.length > INITIAL_PREVIEW_LIMIT
        ? filtered.slice(0, INITIAL_PREVIEW_LIMIT)
        : filtered,
    [filtered]
  );
  const groupedByDay = useMemo(
    () => groupTransactionsByDay(visibleTransactions, todayYmd),
    [visibleTransactions, todayYmd]
  );
  const hasMoreHistory = filtered.length > INITIAL_PREVIEW_LIMIT;
  const selectedMonthLabel = formatMonthLabel(monthFilter);

  const historyHref = useMemo(() => {
    const params = new URLSearchParams();
    if (monthFilter) params.set("month", monthFilter);
    if (query.trim()) params.set("q", query.trim());
    if (typeFilter !== "ALL") params.set("type", typeFilter);
    if (categoryFilter !== "ALL") params.set("category", categoryFilter);
    const qs = params.toString();
    return qs ? `/transactions/history?${qs}` : "/transactions/history";
  }, [monthFilter, query, typeFilter, categoryFilter]);

  const totals = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const t of filtered) {
      if (t.type === "INCOME") inflow += t.amount;
      else if (t.type === "EXPENSE" || t.type === "RENT") outflow += t.amount;
    }
    return { inflow, outflow };
  }, [filtered]);

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setConfirmImport(false);
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvPreview(parseTransactionsCsv(text));
  };

  const handleImportConfirm = () => {
    if (!csvPreview || csvPreview.rows.length === 0) return;
    setImportError(null);
    startTransition(async () => {
      try {
        await importTransactionsAction(csvPreview.rows);
        setConfirmImport(false);
        setShowImport(false);
        setCsvPreview(null);
      } catch (err) {
        setImportError(
          err instanceof Error ? err.message : "Failed to import CSV rows"
        );
      }
    });
  };

  const last4ById = new Map(
    [...creditCards, ...debitAccounts].map((a) => [a.id, a.last4])
  );

  return (
    <div className="space-y-4">
      <PageHero
        label={`Net Flow · ${selectedMonthLabel}`}
        value={totals.inflow - totals.outflow}
        note={
          hasMoreHistory
            ? `${selectedMonthLabel} · Showing latest ${visibleTransactions.length} of ${filtered.length} transactions`
            : `${selectedMonthLabel} · ${filtered.length} transaction(s)`
        }
        stats={[
          { label: "Inflow", value: totals.inflow, tone: "positive" },
          { label: "Outflow", value: totals.outflow, tone: "negative" },
        ]}
        actions={[
          { ...common.expense, label: "Add new", icon: Plus, primary: true },
          {
            label: "Import",
            icon: Upload,
            onClick: () => {
              setCsvPreview(null);
              setImportError(null);
              setConfirmImport(false);
              setShowImport(true);
            },
          },
          {
            label: "Export",
            icon: Download,
            onClick: () => setConfirmExport(true),
          },
          common.more,
        ]}
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex w-full items-center gap-1 sm:w-auto">
          <button
            type="button"
            aria-label="Previous month"
            title="Previous month"
            onClick={() =>
              triggerSwitch(() => setMonthFilter((m) => shiftMonthKey(m, -1)))
            }
            className="inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-background/60 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="relative min-w-0 flex-1 sm:w-44 sm:flex-none">
            <Calendar className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Select
              aria-label="Select month"
              className="w-full pl-9"
              value={monthFilter}
              onChange={(e) => {
                const next = e.target.value;
                triggerSwitch(() => setMonthFilter(next));
              }}
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m === currentMonthKey
                    ? `This month (${formatMonthLabel(m)})`
                    : formatMonthLabel(m)}
                </option>
              ))}
            </Select>
          </div>
          <button
            type="button"
            aria-label="Next month"
            title="Next month"
            disabled={monthFilter >= currentMonthKey}
            onClick={() =>
              triggerSwitch(() => setMonthFilter((m) => shiftMonthKey(m, 1)))
            }
            className="inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-background/60 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <div className="relative w-full sm:flex-1 sm:min-w-[180px] sm:max-w-xs">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search category, method, notes..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Select
          className="flex-1 min-w-[130px] sm:flex-none sm:w-36"
          value={typeFilter}
          onChange={(e) => {
            const next = e.target.value;
            triggerSwitch(() => setTypeFilter(next));
          }}
        >
          <option value="ALL">All Types</option>
          <option value="EXPENSE">Expense</option>
          <option value="INCOME">Income</option>
          <option value="RENT">Rent (CC)</option>
          <option value="TRANSFER">Transfer</option>
        </Select>
        <Select
          className="flex-1 min-w-[140px] sm:flex-none sm:w-44"
          value={categoryFilter}
          onChange={(e) => {
            const next = e.target.value;
            triggerSwitch(() => setCategoryFilter(next));
          }}
        >
          <option value="ALL">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </div>

      {isSwitching ? (
        <TransactionsResultsSkeleton />
      ) : (
        <>
          {/* Mobile list grouped by day (Today, Yesterday, ...) */}
          <Card className="rounded-[22px] px-4 py-3 md:hidden">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate text-[15px] font-semibold">
                  {hasMoreHistory ? "Recent Payments" : "Transactions"}
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  {selectedMonthLabel}
                </p>
              </div>
              {hasMoreHistory && (
                <Link
                  href={historyHref}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-secondary/70 px-2.5 py-1 text-[11px] font-semibold text-foreground transition-colors hover:bg-accent"
                >
                  <History className="h-3 w-3 text-brand-400" />
                  <span>All {filtered.length}</span>
                </Link>
              )}
            </div>
            {filtered.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-xs text-muted-foreground">
                  No transactions found for {selectedMonthLabel}.
                </p>
                {monthFilter === currentMonthKey &&
                  availableMonths.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        triggerSwitch(() => setMonthFilter(availableMonths[1]))
                      }
                      className="mt-2 text-xs font-semibold text-brand-400 hover:underline"
                    >
                      View {formatMonthLabel(availableMonths[1])}
                    </button>
                  )}
              </div>
            ) : (
              <>
                <div className="mt-2 space-y-3">
                  {groupedByDay.map((group) => (
                    <div key={group.dateKey}>
                      <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-1">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {group.label}
                        </span>
                        <span className="flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
                          {group.inflow > 0 && (
                            <CurrencyAmount
                              value={group.inflow}
                              prefix="+"
                              className="font-medium text-emerald-500"
                            />
                          )}
                          {group.outflow > 0 && (
                            <CurrencyAmount
                              value={group.outflow}
                              prefix="−"
                              className="font-medium text-brand-400"
                            />
                          )}
                        </span>
                      </div>
                      <ul className="divide-y divide-border/40">
                        {group.items.map((tx) => {
                          const expanded = openId === tx.id;
                          const last4 = last4ById.get(tx.account_id);
                          const modeLabel = formatPaymentModeLabel(
                            tx.payment_mode
                          );
                          return (
                            <li key={tx.id}>
                              <button
                                type="button"
                                aria-expanded={expanded}
                                onClick={() =>
                                  setOpenId(expanded ? null : tx.id)
                                }
                                className="flex min-h-[58px] w-full items-center gap-2.5 py-1.5"
                              >
                                <TransactionRowContent
                                  tx={tx}
                                  last4={last4}
                                  timeFormat={timeFormat}
                                />
                              </button>
                              {expanded && (
                                <div className="mb-2 space-y-2 rounded-2xl bg-foreground/[0.05] p-3">
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                    {renderTxBankLogo(tx) || (
                                      <PaymentModeIcon
                                        mode={tx.payment_mode}
                                        size="xs"
                                        className="h-5 w-5 rounded-md"
                                      />
                                    )}
                                    <Badge tone="neutral">{modeLabel}</Badge>
                                    {tx.type === "RENT" && tx.rent_platform && (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-background/60 px-2 py-0.5 text-[11px] font-medium text-foreground">
                                        <RentPlatformLogo
                                          platform={tx.rent_platform}
                                          size="xs"
                                          className="h-4 w-4 rounded"
                                        />
                                        {formatRentPlatformLabel(
                                          tx.rent_platform
                                        )}
                                      </span>
                                    )}
                                    <span>
                                      {tx.category}
                                      {tx.account_name
                                        ? ` · ${tx.account_name}`
                                        : ""}
                                      {last4 ? ` (··${last4})` : ""} ·{" "}
                                      {formatDate(tx.date)}
                                    </span>
                                  </div>
                                  {tx.type === "TRANSFER" &&
                                    tx.to_account_name && (
                                      <p className="text-[11px] text-muted-foreground">
                                        To: {tx.to_account_name}
                                      </p>
                                    )}
                                  {tx.type === "RENT" && (
                                    <p className="text-[11px] text-brand-400">
                                      Base:{" "}
                                      {formatCurrency(tx.base_rent_amount)} ·
                                      Platform:{" "}
                                      {formatCurrency(tx.platform_fee)} ·
                                      Bank/GST:{" "}
                                      {formatCurrency(tx.bank_fee_gst)}
                                    </p>
                                  )}
                                  {tx.tags && (
                                    <p className="text-[11px] text-brand-400">
                                      {tx.tags
                                        .split(",")
                                        .map((tag) => tag.trim())
                                        .filter(Boolean)
                                        .map((tag) => `#${tag}`)
                                        .join("  ")}
                                    </p>
                                  )}
                                  <div className="flex justify-end gap-2">
                                    {tx.pending_sync ? (
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={isPending}
                                        onClick={() => {
                                          if (tx.client_request_id) {
                                            void discardPendingItem(
                                              tx.client_request_id
                                            );
                                          }
                                        }}
                                      >
                                        <Trash2 className="h-3.5 w-3.5 text-destructive" />{" "}
                                        Discard queued
                                      </Button>
                                    ) : (
                                      <>
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          disabled={isPending}
                                          onClick={() => setEditingTx(tx)}
                                        >
                                          <Pencil className="h-3.5 w-3.5" />{" "}
                                          Edit
                                        </Button>
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          disabled={isPending}
                                          onClick={() => setPendingDelete(tx)}
                                        >
                                          <Trash2 className="h-3.5 w-3.5 text-destructive" />{" "}
                                          Delete
                                        </Button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
                {hasMoreHistory && (
                  <div className="mt-3 border-t border-border/70 pt-3">
                    <Link
                      href={historyHref}
                      className="btn-red flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold transition-opacity hover:opacity-95"
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>
                        Payment History ({filtered.length} in{" "}
                        {selectedMonthLabel})
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
              </>
            )}
          </Card>

          {/* Desktop Table grouped by day (Today, Yesterday, ...) */}
          <Card className="hidden md:block">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold">{selectedMonthLabel}</h2>
                <span className="text-xs text-muted-foreground">
                  {hasMoreHistory
                    ? `Showing latest ${visibleTransactions.length} of ${filtered.length} transactions`
                    : `${filtered.length} transaction(s)`}
                </span>
              </div>
              <Link
                href={historyHref}
                className={
                  hasMoreHistory
                    ? "btn-red inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-opacity hover:opacity-95"
                    : "inline-flex items-center gap-1.5 text-xs font-semibold text-brand-400 hover:underline"
                }
              >
                <History className="h-3.5 w-3.5" />
                <span>Open Payment History</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <CardContent className="app-scroll overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">
                      Category &amp; Details
                    </th>
                    <th className="px-4 py-3 font-medium">
                      Payment Method &amp; Account
                    </th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 text-right font-medium">Amount</th>
                    <th className="px-4 py-3 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-xs text-muted-foreground"
                      >
                        No transactions found for {selectedMonthLabel}.
                      </td>
                    </tr>
                  ) : (
                    groupedByDay.map((group) => (
                      <DayTableGroupRows
                        key={group.dateKey}
                        group={group}
                        last4ById={last4ById}
                        renderTxBankLogo={renderTxBankLogo}
                        isPending={isPending}
                        onEdit={setEditingTx}
                        onDelete={setPendingDelete}
                        onDiscardPending={(reqId) =>
                          void discardPendingItem(reqId)
                        }
                      />
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
            {hasMoreHistory && (
              <div className="flex items-center justify-between border-t border-border/70 px-4 py-3">
                <span className="text-xs text-muted-foreground">
                  {filtered.length - visibleTransactions.length} more
                  transaction(s) in {selectedMonthLabel}
                </span>
                <Link
                  href={historyHref}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-400 hover:underline"
                >
                  <History className="h-3.5 w-3.5" />
                  <span>View full Payment History ({filtered.length})</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </Card>
        </>
      )}

      {editingTx && (
        <TransactionFormModal
          key={editingTx.id}
          open={true}
          onClose={() => setEditingTx(null)}
          creditCards={creditCards}
          debitAccounts={debitAccounts}
          initialTx={editingTx}
        />
      )}

      <ModalDialog
        open={showImport}
        onClose={() => {
          setConfirmImport(false);
          setShowImport(false);
        }}
        disabled={isPending}
        size="lg"
        eyebrow="CSV Import"
        title="Import Transactions from CSV"
        subtitle="Supports Chelav CSV exports or bank CSVs with Date, Amount, Type, Category, Payment Mode, and Notes columns."
      >
        <div className="space-y-4">
          <Input type="file" accept=".csv,text/csv" onChange={handleCsvFile} />

          {csvPreview && (
            <div className="space-y-3">
              <div className="text-xs text-muted-foreground">
                Parsed{" "}
                <strong className="text-foreground">
                  {csvPreview.rows.length}
                </strong>{" "}
                valid row(s)
                {csvPreview.errors.length > 0 &&
                  ` · ${csvPreview.errors.length} skipped`}
                .
              </div>

              {csvPreview.errors.length > 0 && (
                <div className="app-scroll max-h-24 overflow-y-auto rounded-lg bg-amber-500/10 p-2.5 text-xs text-amber-600 dark:text-amber-400">
                  {csvPreview.errors.slice(0, 5).map((err, i) => (
                    <div key={i}>{err}</div>
                  ))}
                </div>
              )}

              {csvPreview.rows.length > 0 && (
                <div className="app-scroll max-h-56 overflow-y-auto rounded-lg border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Type</th>
                        <th className="px-3 py-2">Category</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {csvPreview.rows.slice(0, 15).map((r, i) => (
                        <tr key={i}>
                          <td className="px-3 py-1.5">{r.date}</td>
                          <td className="px-3 py-1.5">{r.type}</td>
                          <td className="px-3 py-1.5">{r.category}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">
                            {formatCurrency(r.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {importError && (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {importError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setConfirmImport(false);
                setShowImport(false);
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={
                isPending || !csvPreview || csvPreview.rows.length === 0
              }
              onClick={() => {
                setImportError(null);
                setConfirmImport(true);
              }}
            >
              {`Import ${csvPreview?.rows.length ?? 0} Rows`}
            </Button>
          </div>
        </div>
      </ModalDialog>

      {confirmExport && (
        <ConfirmDialog
          open
          tone="brand"
          icon={Download}
          title="Export transactions to CSV?"
          description={
            filtered.length > 0
              ? `Download a CSV file containing ${filtered.length} currently ${
                  filtered.length === optimisticTransactions.length
                    ? "recorded"
                    : "filtered"
                } transaction(s)?`
              : "No transactions match the current filter. Only the CSV header row will be downloaded."
          }
          confirmLabel="Export CSV"
          onCancel={() => setConfirmExport(false)}
          onConfirm={() => {
            exportTransactionsToCSV(filtered);
            setConfirmExport(false);
          }}
        />
      )}

      {confirmImport && csvPreview && csvPreview.rows.length > 0 && (
        <ConfirmDialog
          open
          tone="brand"
          icon={Upload}
          title={`Import ${csvPreview.rows.length} transaction(s)?`}
          description="This will add the parsed CSV rows as new transactions in your ledger. Existing transactions and account/card balances will not be overwritten."
          confirmLabel="Confirm Import"
          pendingLabel="Importing..."
          isPending={isPending}
          error={importError}
          onCancel={() => setConfirmImport(false)}
          onConfirm={handleImportConfirm}
        />
      )}

      {pendingDelete && (
        <ConfirmDialog
          open
          title={`Delete "${pendingDelete.notes || pendingDelete.category}"?`}
          description={`This will permanently remove the ${formatCurrency(pendingDelete.amount)} transaction and revert any linked account or card balance.`}
          isPending={isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const target = pendingDelete;
            startTransition(async () => {
              removeOptimisticTx(target.id);
              await deleteRecordAction("Transactions", target.id);
              setPendingDelete(null);
            });
          }}
        />
      )}
    </div>
  );
}

function DayTableGroupRows({
  group,
  last4ById,
  renderTxBankLogo,
  isPending,
  onEdit,
  onDelete,
  onDiscardPending,
}: {
  group: TransactionDayGroup;
  last4ById: Map<string, string>;
  renderTxBankLogo: (tx: Transaction) => React.ReactNode;
  isPending: boolean;
  onEdit: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => void;
  onDiscardPending: (clientRequestId: string) => void;
}) {
  return (
    <Fragment>
      <tr className="bg-muted/35">
        <td colSpan={6} className="px-4 py-2">
          <div className="flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-foreground">
                {group.label}
              </span>
              <span className="text-muted-foreground">
                · {group.items.length} item(s)
              </span>
            </div>
            <div className="flex items-center gap-3 tabular-nums">
              {group.inflow > 0 && (
                <CurrencyAmount
                  value={group.inflow}
                  prefix="+"
                  className="font-medium text-emerald-500"
                />
              )}
              {group.outflow > 0 && (
                <CurrencyAmount
                  value={group.outflow}
                  prefix="−"
                  className="font-medium text-brand-400"
                />
              )}
            </div>
          </div>
        </td>
      </tr>
      {group.items.map((tx) => {
        const last4 = last4ById.get(tx.account_id);
        const modeLabel = formatPaymentModeLabel(tx.payment_mode);
        return (
          <tr key={tx.id} className="hover:bg-muted/30">
            <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
              {formatDate(tx.date)}
            </td>
            <td className="px-4 py-3">
              <div className="inline-flex items-center gap-1.5 font-medium">
                <CategoryIcon
                  categoryName={tx.category}
                  group={tx.type}
                  className="h-3.5 w-3.5 shrink-0 text-brand-400"
                />
                <span>{tx.category}</span>
              </div>
              {tx.type === "RENT" && (
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-brand-500">
                  {tx.rent_platform && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-500/10 px-1.5 py-0.5 font-medium text-foreground">
                      <RentPlatformLogo
                        platform={tx.rent_platform}
                        size="xs"
                        className="h-3.5 w-3.5 rounded"
                      />
                      {formatRentPlatformLabel(tx.rent_platform)}
                    </span>
                  )}
                  <span>
                    Base: {formatCurrency(tx.base_rent_amount)} · Platform:{" "}
                    {formatCurrency(tx.platform_fee)} · Bank/GST:{" "}
                    {formatCurrency(tx.bank_fee_gst)}
                  </span>
                </div>
              )}
              {tx.notes && (
                <div className="text-xs text-muted-foreground">{tx.notes}</div>
              )}
              {tx.tags && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {tx.tags
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean)
                    .map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-brand-500/10 px-1.5 py-0.5 text-[10px] font-medium text-brand-600 dark:text-brand-400"
                      >
                        #{tag}
                      </span>
                    ))}
                </div>
              )}
            </td>
            <td className="px-4 py-3 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-1.5">
                {renderTxBankLogo(tx) || (
                  <PaymentModeIcon
                    mode={tx.payment_mode}
                    size="xs"
                    className="h-5 w-5 rounded-md"
                  />
                )}
                <Badge tone="neutral">{modeLabel}</Badge>
                {tx.account_name && (
                  <span className="text-foreground/85">
                    {tx.account_name}
                    {last4 ? ` ··${last4}` : ""}
                  </span>
                )}
                {!tx.account_name && last4 && <span>··{last4}</span>}
                {tx.type === "TRANSFER" && tx.to_account_name && (
                  <span className="text-muted-foreground">
                    → {tx.to_account_name}
                  </span>
                )}
              </div>
            </td>
            <td className="px-4 py-3">
              <Badge
                tone={
                  tx.type === "INCOME"
                    ? "success"
                    : tx.type === "RENT"
                      ? "info"
                      : tx.type === "TRANSFER"
                        ? "warning"
                        : "neutral"
                }
              >
                {tx.type}
              </Badge>
            </td>
            <td
              className={`whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums ${getTransactionAmountClass(
                tx.type
              )}`}
            >
              <CurrencyAmount
                value={tx.amount}
                prefix={
                  tx.type === "INCOME" ? "+" : tx.type === "TRANSFER" ? "" : "−"
                }
              />
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right">
              {tx.pending_sync ? (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    if (tx.client_request_id) {
                      onDiscardPending(tx.client_request_id);
                    }
                  }}
                  className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  title="Discard queued transaction"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ) : (
                <div className="inline-flex items-center gap-1">
                  <button
                    disabled={isPending}
                    onClick={() => onEdit(tx)}
                    className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    title="Edit transaction"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    disabled={isPending}
                    onClick={() => onDelete(tx)}
                    className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    title="Delete transaction (reverts linked balance)"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </td>
          </tr>
        );
      })}
    </Fragment>
  );
}
