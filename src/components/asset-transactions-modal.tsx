"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Banknote, History, Search, X } from "lucide-react";
import {
  computeAssetTransactionSummary,
  formatMonthLabel,
  formatPaymentModeLabel,
  getTransactionsForAsset,
  groupTransactionsByDay,
  listAvailableMonths,
} from "@/lib/finance-logic";
import { formatCurrency, formatDate, todayISO } from "@/lib/utils";
import { formatRentPlatformLabel } from "@/lib/rent-platforms";
import type { CardNetwork, Transaction } from "@/types/finance";
import { TransactionRowContent } from "./home/recent-transactions";
import { BankLogo } from "./ui/bank-logo";
import { CardNetworkLogo } from "./ui/card-network-logo";
import { CurrencyAmount } from "./ui/currency";
import { PaymentModeIcon } from "./ui/payment-mode-icon";
import { RentPlatformLogo } from "./ui/rent-platform-logo";
import { Badge, Input, Select } from "./ui/primitives";
import { useTimeFormat } from "./ui/time-format-store";

const emptySubscribe = () => () => {};

export interface SelectedAssetMeta {
  id: string;
  kind: "card" | "bank" | "cash";
  title: string;
  subtitle: string;
  logoKey?: string;
  bankHint: string;
  last4?: string;
  cardNetwork?: CardNetwork;
}

export function AssetTransactionsModal({
  asset,
  transactions,
  onClose,
}: {
  asset: SelectedAssetMeta | null;
  transactions: Transaction[];
  onClose: () => void;
}) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [query, setQuery] = useState("");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [openTxId, setOpenTxId] = useState<string | null>(null);
  const [timeFormat] = useTimeFormat();

  useEffect(() => {
    if (!asset) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [asset, onClose]);

  const todayYmd = todayISO();
  const assetTransactions = useMemo(
    () => (asset ? getTransactionsForAsset(transactions, asset.id) : []),
    [transactions, asset]
  );

  const availableMonths = useMemo(
    () => listAvailableMonths(assetTransactions, ""),
    [assetTransactions]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assetTransactions.filter((t) => {
      if (monthFilter !== "ALL" && !t.date.startsWith(monthFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        t.category.toLowerCase().includes(q) ||
        t.notes.toLowerCase().includes(q) ||
        t.tags.toLowerCase().includes(q) ||
        t.account_name.toLowerCase().includes(q) ||
        (t.to_account_name || "").toLowerCase().includes(q) ||
        (t.rent_platform || "").toLowerCase().includes(q) ||
        formatRentPlatformLabel(t.rent_platform).toLowerCase().includes(q) ||
        formatPaymentModeLabel(t.payment_mode).toLowerCase().includes(q)
      );
    });
  }, [assetTransactions, monthFilter, query]);

  const summary = useMemo(
    () =>
      asset
        ? computeAssetTransactionSummary(filtered, asset.id)
        : { count: 0, inflow: 0, outflow: 0 },
    [filtered, asset]
  );

  const groupedByDay = useMemo(
    () => groupTransactionsByDay(filtered, todayYmd),
    [filtered, todayYmd]
  );

  const historyHref = useMemo(() => {
    if (!asset) return "/transactions/history";
    const params = new URLSearchParams();
    params.set("account", asset.id);
    if (monthFilter !== "ALL") params.set("month", monthFilter);
    if (query.trim()) params.set("q", query.trim());
    return `/transactions/history?${params.toString()}`;
  }, [asset, monthFilter, query]);

  if (!mounted || !asset) return null;

  return createPortal(
    <div
      className="modal-backdrop-in fixed inset-0 z-[60] flex items-end justify-center bg-black/75 p-0 pt-[env(safe-area-inset-top)] backdrop-blur-md sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${asset.title} transactions`}
        onClick={(e) => e.stopPropagation()}
        className="modal-panel-in sheet relative flex max-h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)] w-full flex-col rounded-t-[28px] border border-border/90 pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-3 shadow-[0_28px_90px_-16px_rgba(0,0,0,0.65)] ring-1 ring-black/5 dark:border-white/15 dark:shadow-[0_32px_100px_-12px_rgba(0,0,0,0.92)] dark:ring-white/10 sm:max-h-[86dvh] sm:max-w-2xl sm:rounded-[28px] sm:p-6"
      >
        {/* Mobile grab handle */}
        <div
          aria-hidden="true"
          className="mx-auto mb-2.5 h-1 w-10 shrink-0 rounded-full bg-foreground/20 sm:hidden"
        />

        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/70 pb-3.5">
          <div className="flex min-w-0 items-center gap-3">
            {asset.kind === "cash" ? (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/12 text-emerald-500 shadow-sm">
                <Banknote className="h-4 w-4" />
              </span>
            ) : (
              <BankLogo
                logoKey={asset.logoKey}
                hint={asset.bankHint}
                kind={asset.kind}
                size="sm"
                className="rounded-xl shadow-sm"
              />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-bold text-foreground">
                  {asset.title}
                </h2>
                {asset.cardNetwork && asset.cardNetwork !== "OTHER" && (
                  <CardNetworkLogo
                    network={asset.cardNetwork}
                    shape="round"
                    size="xs"
                  />
                )}
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {asset.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close transactions sheet"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary pills */}
        <div className="mt-3 grid shrink-0 grid-cols-3 gap-2">
          <div className="rounded-2xl border border-border/70 bg-background/40 px-3 py-2">
            <span className="block text-[10px] font-medium text-muted-foreground">
              Transactions
            </span>
            <span className="text-sm font-bold text-foreground tabular-nums">
              {summary.count}
            </span>
          </div>
          <div className="rounded-2xl border border-border/70 bg-background/40 px-3 py-2">
            <span className="block text-[10px] font-medium text-muted-foreground">
              {asset.kind === "card" ? "Total Spend" : "Outflow"}
            </span>
            <CurrencyAmount
              value={summary.outflow}
              className="text-sm font-bold text-brand-400"
            />
          </div>
          <div className="rounded-2xl border border-border/70 bg-background/40 px-3 py-2">
            <span className="block text-[10px] font-medium text-muted-foreground">
              {asset.kind === "card" ? "Payments / Credits" : "Inflow"}
            </span>
            <CurrencyAmount
              value={summary.inflow}
              className="text-sm font-bold text-emerald-500"
            />
          </div>
        </div>

        {/* Search & Month filter */}
        <div className="mt-3 flex shrink-0 flex-wrap items-center gap-2">
          <div className="relative min-w-[160px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="h-9 pl-9 text-xs"
              placeholder="Search category, method, notes..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {availableMonths.length > 0 && (
            <Select
              aria-label="Filter by month"
              className="h-9 w-36 text-xs sm:w-44"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
            >
              <option value="ALL">All Months</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </Select>
          )}
        </div>

        {/* Scrollable transactions grouped by day */}
        <div className="app-scroll mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
          {groupedByDay.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border py-10 text-center">
              <p className="text-xs font-medium text-muted-foreground">
                {assetTransactions.length === 0
                  ? `No transactions recorded using ${asset.title} yet.`
                  : "No transactions match the current filter."}
              </p>
            </div>
          ) : (
            <div className="space-y-3 pb-2">
              {groupedByDay.map((group) => (
                <div key={group.dateKey}>
                  <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {group.label}
                    </span>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {group.items.length} item(s)
                    </span>
                  </div>
                  <ul className="divide-y divide-border/40">
                    {group.items.map((tx) => {
                      const expanded = openTxId === tx.id;
                      const isIncomingAssetTx =
                        tx.to_account_id === asset.id &&
                        tx.account_id !== asset.id;
                      const incomingTransferTx =
                        isIncomingAssetTx && tx.type === "TRANSFER"
                          ? { ...tx, type: "INCOME" as const }
                          : tx;
                      return (
                        <li key={tx.id}>
                          <button
                            type="button"
                            aria-expanded={expanded}
                            onClick={() => setOpenTxId(expanded ? null : tx.id)}
                            className="flex min-h-[58px] w-full items-center gap-2.5 py-1.5"
                          >
                            <TransactionRowContent
                              tx={incomingTransferTx}
                              last4={asset.last4}
                              timeFormat={timeFormat}
                            />
                          </button>
                          {expanded && (
                            <div className="mb-2 space-y-1.5 rounded-2xl bg-foreground/[0.05] p-3 text-xs text-muted-foreground">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <PaymentModeIcon
                                  mode={tx.payment_mode}
                                  size="xs"
                                  className="h-5 w-5 rounded-md"
                                />
                                <Badge tone="neutral">
                                  {formatPaymentModeLabel(tx.payment_mode)}
                                </Badge>
                                {tx.type === "RENT" && tx.rent_platform && (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-background/60 px-2 py-0.5 text-[11px] font-medium text-foreground">
                                    <RentPlatformLogo
                                      platform={tx.rent_platform}
                                      size="xs"
                                      className="h-4 w-4 rounded"
                                    />
                                    {formatRentPlatformLabel(tx.rent_platform)}
                                  </span>
                                )}
                                <span>
                                  {tx.category} · {formatDate(tx.date)}
                                </span>
                              </div>
                              {isIncomingAssetTx && tx.account_name && (
                                <p className="text-[11px] text-emerald-500">
                                  Received from: {tx.account_name}
                                </p>
                              )}
                              {!isIncomingAssetTx && tx.to_account_name && (
                                <p className="text-[11px] text-muted-foreground">
                                  Transferred to: {tx.to_account_name}
                                </p>
                              )}
                              {tx.notes && (
                                <p className="text-foreground/90">{tx.notes}</p>
                              )}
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
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer link to full Payment History */}
        <div className="mt-3 flex shrink-0 items-center justify-between border-t border-border/70 pt-3">
          <span className="text-[11px] text-muted-foreground">
            Tap any transaction to inspect details
          </span>
          <Link
            href={historyHref}
            onClick={onClose}
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-400 hover:underline"
          >
            <History className="h-3.5 w-3.5" />
            <span>Payment History</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>,
    document.body
  );
}
