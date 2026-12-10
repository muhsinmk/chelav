"use client";

import Link from "next/link";
import { useMemo, useOptimistic, useState, useTransition } from "react";
import {
  ArrowRight,
  Download,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  deleteRecordAction,
  importTransactionsAction,
} from "@/app/actions/finance";
import { exportTransactionsToCSV } from "@/lib/export";
import {
  parseTransactionsCsv,
  type ParsedCsvTransaction,
} from "@/lib/finance-logic";
import {
  formatCurrency,
  formatDate,
  getTransactionAmountClass,
} from "@/lib/utils";
import type { CreditCard, DebitAccount, Transaction } from "@/types/finance";
import { TransactionRowContent } from "./home/recent-transactions";
import { TransactionFormModal } from "./quick-add-modal";
import { BankLogo } from "./ui/bank-logo";
import { CategoryIcon } from "./ui/category-icon";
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
import { useShell } from "./shell-context";
import { useOptionSwitchSkeleton } from "./ui/use-option-skeleton";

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
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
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
    for (const t of optimisticTransactions) {
      if (t.category) set.add(t.category);
    }
    return Array.from(set).sort();
  }, [masterCategories, optimisticTransactions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...optimisticTransactions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((t) => {
        if (typeFilter !== "ALL" && t.type !== typeFilter) return false;
        if (categoryFilter !== "ALL" && t.category !== categoryFilter)
          return false;
        if (!q) return true;
        return (
          t.category.toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q) ||
          t.tags.toLowerCase().includes(q) ||
          t.account_name.toLowerCase().includes(q)
        );
      });
  }, [optimisticTransactions, query, typeFilter, categoryFilter]);

  const visibleTransactions = useMemo(
    () =>
      filtered.length > INITIAL_PREVIEW_LIMIT
        ? filtered.slice(0, INITIAL_PREVIEW_LIMIT)
        : filtered,
    [filtered]
  );
  const hasMoreHistory = filtered.length > INITIAL_PREVIEW_LIMIT;

  const historyHref = useMemo(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (typeFilter !== "ALL") params.set("type", typeFilter);
    if (categoryFilter !== "ALL") params.set("category", categoryFilter);
    const qs = params.toString();
    return qs ? `/transactions/history?${qs}` : "/transactions/history";
  }, [query, typeFilter, categoryFilter]);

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
        label="Net flow"
        value={totals.inflow - totals.outflow}
        note={
          hasMoreHistory
            ? `Showing latest ${visibleTransactions.length} of ${filtered.length} transactions`
            : `${filtered.length} transaction(s) shown`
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
        <div className="relative w-full sm:flex-1 sm:min-w-[180px] sm:max-w-xs">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search category, tags, notes..."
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
          {/* Mobile list */}
          <Card className="rounded-[22px] px-4 py-3 md:hidden">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold">
                {hasMoreHistory ? "Recent Payments" : "Transactions"}
              </h2>
              {hasMoreHistory && (
                <Link
                  href={historyHref}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/70 px-2.5 py-1 text-[11px] font-semibold text-foreground transition-colors hover:bg-accent"
                >
                  <History className="h-3 w-3 text-brand-400" />
                  <span>All {filtered.length}</span>
                </Link>
              )}
            </div>
            {filtered.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No matching transactions found.
              </p>
            ) : (
              <>
                <ul className="mt-1">
                  {visibleTransactions.map((tx) => {
                    const expanded = openId === tx.id;
                    return (
                      <li key={tx.id}>
                        <button
                          type="button"
                          aria-expanded={expanded}
                          onClick={() => setOpenId(expanded ? null : tx.id)}
                          className="flex h-[56px] w-full items-center gap-2.5"
                        >
                          <TransactionRowContent
                            tx={tx}
                            last4={last4ById.get(tx.account_id)}
                          />
                        </button>
                        {expanded && (
                          <div className="mb-2 space-y-2 rounded-2xl bg-foreground/[0.05] p-3">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                              {renderTxBankLogo(tx)}
                              <span>
                                {tx.category} ·{" "}
                                {tx.account_name || tx.payment_mode} ·{" "}
                                {formatDate(tx.date)}
                              </span>
                            </div>
                            {tx.type === "RENT" && (
                              <p className="text-[11px] text-brand-400">
                                Base: {formatCurrency(tx.base_rent_amount)} ·
                                Platform: {formatCurrency(tx.platform_fee)} ·
                                Bank/GST: {formatCurrency(tx.bank_fee_gst)}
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
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={isPending}
                                onClick={() => setEditingTx(tx)}
                              >
                                <Pencil className="h-3.5 w-3.5" /> Edit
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
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {hasMoreHistory && (
                  <div className="mt-2 border-t border-border/70 pt-3">
                    <Link
                      href={historyHref}
                      className="btn-red flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold transition-opacity hover:opacity-95"
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>
                        Payment History ({filtered.length} transactions)
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
              </>
            )}
          </Card>

          {/* Desktop Table */}
          <Card className="hidden md:block">
            {hasMoreHistory && (
              <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
                <p className="text-xs text-muted-foreground">
                  Showing latest{" "}
                  <strong className="text-foreground">
                    {visibleTransactions.length}
                  </strong>{" "}
                  of{" "}
                  <strong className="text-foreground">{filtered.length}</strong>{" "}
                  transactions
                </p>
                <Link
                  href={historyHref}
                  className="btn-red inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-opacity hover:opacity-95"
                >
                  <History className="h-3.5 w-3.5" />
                  <span>Open Payment History</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
            <CardContent className="app-scroll overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">
                      Category & Details
                    </th>
                    <th className="px-4 py-3 font-medium">Mode / Account</th>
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
                        No matching transactions found.
                      </td>
                    </tr>
                  ) : (
                    visibleTransactions.map((tx) => (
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
                            <div className="text-[11px] text-brand-500">
                              Base: {formatCurrency(tx.base_rent_amount)} ·
                              Platform: {formatCurrency(tx.platform_fee)} ·
                              Bank/GST: {formatCurrency(tx.bank_fee_gst)}
                            </div>
                          )}
                          {tx.notes && (
                            <div className="text-xs text-muted-foreground">
                              {tx.notes}
                            </div>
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
                          <span className="inline-flex items-center gap-2">
                            {renderTxBankLogo(tx)}
                            <span>{tx.account_name || tx.payment_mode}</span>
                          </span>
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
                          {tx.type === "INCOME"
                            ? "+"
                            : tx.type === "TRANSFER"
                              ? ""
                              : "-"}
                          {formatCurrency(tx.amount)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              disabled={isPending}
                              onClick={() => setEditingTx(tx)}
                              className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                              title="Edit transaction"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              disabled={isPending}
                              onClick={() => setPendingDelete(tx)}
                              className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              title="Delete transaction (reverts linked balance)"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
            {hasMoreHistory && (
              <div className="flex items-center justify-between border-t border-border/70 px-4 py-3">
                <span className="text-xs text-muted-foreground">
                  {filtered.length - visibleTransactions.length} older
                  transaction(s) in archive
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

      {showImport && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 pt-[env(safe-area-inset-top)] backdrop-blur-sm sm:items-center sm:p-4">
          <div className="app-scroll max-h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)] w-full space-y-4 overflow-y-auto overscroll-contain sheet rounded-t-[28px] pb-[max(1.25rem,env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pt-5 sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-[28px] sm:p-6 sm:pb-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">
                  Import Transactions from CSV
                </h2>
                <p className="text-xs text-muted-foreground">
                  Supports Chelav CSV exports or bank CSVs with Date, Amount,
                  Type, Category, Payment Mode, and Notes columns.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmImport(false);
                  setShowImport(false);
                }}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <Input
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvFile}
            />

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
        </div>
      )}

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
