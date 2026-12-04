"use client";

import { useMemo, useState, useTransition } from "react";
import { Download, Pencil, Search, Trash2, Upload, X } from "lucide-react";
import {
  deleteRecordAction,
  importTransactionsAction,
} from "@/app/actions/finance";
import { exportTransactionsToCSV } from "@/lib/export";
import {
  parseTransactionsCsv,
  type ParsedCsvTransaction,
} from "@/lib/finance-logic";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { CreditCard, DebitAccount, Transaction } from "@/types/finance";
import { TransactionFormModal } from "./quick-add-modal";
import { BankLogo } from "./ui/bank-logo";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Select,
} from "./ui/primitives";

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
  const [isPending, startTransition] = useTransition();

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

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const t of transactions) {
      if (t.category) set.add(t.category);
    }
    return Array.from(set).sort();
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...transactions]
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
  }, [transactions, query, typeFilter, categoryFilter]);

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
        setShowImport(false);
        setCsvPreview(null);
      } catch (err) {
        setImportError(
          err instanceof Error ? err.message : "Failed to import CSV rows"
        );
      }
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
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
            onChange={(e) => setTypeFilter(e.target.value)}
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
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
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
            className="flex-1 sm:flex-none"
            onClick={() => {
              setCsvPreview(null);
              setImportError(null);
              setShowImport(true);
            }}
          >
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1 sm:flex-none"
            onClick={() => exportTransactionsToCSV(filtered)}
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card/60 px-4 py-2.5 text-xs">
        <span className="text-muted-foreground">
          Showing <strong className="text-foreground">{filtered.length}</strong>{" "}
          transaction(s)
        </span>
        <span className="text-muted-foreground tabular-nums">
          Inflow:{" "}
          <strong className="text-emerald-500">
            +{formatCurrency(totals.inflow)}
          </strong>
        </span>
        <span className="text-muted-foreground tabular-nums">
          Outflow:{" "}
          <strong className="text-rose-500">
            -{formatCurrency(totals.outflow)}
          </strong>
        </span>
      </div>

      {/* Mobile Card List */}
      <div className="space-y-3 md:hidden">
        {filtered.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-xs text-muted-foreground">
              No matching transactions found.
            </CardContent>
          </Card>
        ) : (
          filtered.map((tx) => (
            <Card key={tx.id}>
              <CardContent className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-sm">
                      {tx.category}
                    </p>
                    <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                      <span>{formatDate(tx.date)} ·</span>
                      {renderTxBankLogo(tx)}
                      <span className="truncate">
                        {tx.account_name || tx.payment_mode}
                      </span>
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-bold tabular-nums ${
                        tx.type === "INCOME" ? "text-emerald-500" : ""
                      }`}
                    >
                      {tx.type === "INCOME"
                        ? "+"
                        : tx.type === "TRANSFER"
                          ? ""
                          : "-"}
                      {formatCurrency(tx.amount)}
                    </p>
                    <Badge
                      className="mt-1"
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
                  </div>
                </div>
                {tx.type === "RENT" && (
                  <p className="text-[11px] text-indigo-500">
                    Base: {formatCurrency(tx.base_rent_amount)} · Platform:{" "}
                    {formatCurrency(tx.platform_fee)} · Bank/GST:{" "}
                    {formatCurrency(tx.bank_fee_gst)}
                  </p>
                )}
                {tx.notes && (
                  <p className="text-xs text-muted-foreground">{tx.notes}</p>
                )}
                {tx.tags && (
                  <div className="flex flex-wrap gap-1">
                    {tx.tags
                      .split(",")
                      .map((t) => t.trim())
                      .filter(Boolean)
                      .map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 dark:text-indigo-400"
                        >
                          #{tag}
                        </span>
                      ))}
                  </div>
                )}
                <div className="flex justify-end gap-2 border-t border-border/70 pt-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    onClick={() => setEditingTx(tx)}
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        await deleteRecordAction("Transactions", tx.id);
                      })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" /> Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Desktop Table */}
      <Card className="hidden md:block">
        <CardContent className="app-scroll overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Category & Details</th>
                <th className="px-4 py-3 font-medium">Mode / Account</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 text-right font-medium">Amount</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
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
                filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-muted/30">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                      {formatDate(tx.date)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{tx.category}</div>
                      {tx.type === "RENT" && (
                        <div className="text-[11px] text-indigo-500">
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
                                className="rounded-md bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 dark:text-indigo-400"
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
                      className={`whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums ${
                        tx.type === "INCOME" ? "text-emerald-500" : ""
                      }`}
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
                          onClick={() =>
                            startTransition(async () => {
                              await deleteRecordAction("Transactions", tx.id);
                            })
                          }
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
      </Card>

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
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="app-scroll max-h-[92dvh] w-full max-w-2xl space-y-4 overflow-y-auto overscroll-contain rounded-t-2xl border border-border bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:p-6 sm:pb-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">
                  Import Transactions from CSV
                </h2>
                <p className="text-xs text-muted-foreground">
                  Supports FinLedger CSV exports or bank CSVs with Date, Amount,
                  Type, Category, Payment Mode, and Notes columns.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImport(false)}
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
                onClick={() => setShowImport(false)}
              >
                Cancel
              </Button>
              <Button
                disabled={
                  isPending || !csvPreview || csvPreview.rows.length === 0
                }
                onClick={handleImportConfirm}
              >
                {isPending
                  ? "Importing..."
                  : `Import ${csvPreview?.rows.length ?? 0} Rows`}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
