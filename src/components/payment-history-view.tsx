"use client";

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { ArrowLeft, History, Search } from "lucide-react";
import {
  formatMonthLabel,
  formatPaymentModeLabel,
  groupTransactionsByDay,
} from "@/lib/finance-logic";
import {
  formatCurrency,
  formatDate,
  getTransactionAmountClass,
  todayISO,
} from "@/lib/utils";
import { formatRentPlatformLabel } from "@/lib/rent-platforms";
import type { CreditCard, DebitAccount, Transaction } from "@/types/finance";
import { useMergedPendingTransactions } from "./offline-sync";
import { TransactionRowContent } from "./home/recent-transactions";
import { BankLogo } from "./ui/bank-logo";
import { CategoryIcon } from "./ui/category-icon";
import { CurrencyAmount } from "./ui/currency";
import { PaymentModeIcon } from "./ui/payment-mode-icon";
import { useTimeFormat } from "./ui/time-format-store";
import { RentPlatformLogo } from "./ui/rent-platform-logo";
import { Badge, Card, CardContent, Input, Select } from "./ui/primitives";
import { useShell } from "./shell-context";
import { TransactionsResultsSkeleton } from "./ui/page-skeletons";
import { useOptionSwitchSkeleton } from "./ui/use-option-skeleton";

export function PaymentHistoryView({
  transactions,
  creditCards,
  debitAccounts,
  initialQuery = "",
  initialType = "ALL",
  initialCategory = "ALL",
  initialMonth = "ALL",
  initialAccount = "ALL",
}: {
  transactions: Transaction[];
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
  initialQuery?: string;
  initialType?: string;
  initialCategory?: string;
  initialMonth?: string;
  initialAccount?: string;
}) {
  const todayYmd = todayISO();
  const [query, setQuery] = useState(initialQuery);
  const [typeFilter, setTypeFilter] = useState(initialType || "ALL");
  const [categoryFilter, setCategoryFilter] = useState(
    initialCategory || "ALL"
  );
  const [monthFilter, setMonthFilter] = useState(initialMonth || "ALL");
  const [accountFilter, setAccountFilter] = useState(initialAccount || "ALL");
  const [openId, setOpenId] = useState<string | null>(null);
  const [timeFormat] = useTimeFormat();
  const { isSwitching, triggerSwitch } = useOptionSwitchSkeleton(140);
  const { categories: masterCategories } = useShell();
  const mergedTransactions = useMergedPendingTransactions(
    transactions,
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
  const last4ById = useMemo(
    () =>
      new Map([...creditCards, ...debitAccounts].map((a) => [a.id, a.last4])),
    [creditCards, debitAccounts]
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
    const set = new Set<string>(masterCategories.map((c) => c.name));
    for (const t of mergedTransactions) {
      if (t.category) set.add(t.category);
    }
    return Array.from(set).sort();
  }, [masterCategories, mergedTransactions]);

  const months = useMemo(() => {
    const set = new Set<string>();
    if (monthFilter !== "ALL" && /^\d{4}-\d{2}$/.test(monthFilter)) {
      set.add(monthFilter);
    }
    for (const t of mergedTransactions) {
      if (t.date && t.date.length >= 7) {
        set.add(t.date.slice(0, 7));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [mergedTransactions, monthFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...mergedTransactions]
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          (b.created_at || "").localeCompare(a.created_at || "")
      )
      .filter((t) => {
        if (
          accountFilter !== "ALL" &&
          t.account_id !== accountFilter &&
          t.to_account_id !== accountFilter
        ) {
          return false;
        }
        if (typeFilter !== "ALL" && t.type !== typeFilter) return false;
        if (categoryFilter !== "ALL" && t.category !== categoryFilter)
          return false;
        if (monthFilter !== "ALL" && !t.date.startsWith(monthFilter))
          return false;
        if (!q) return true;
        return (
          t.category.toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q) ||
          t.tags.toLowerCase().includes(q) ||
          t.account_name.toLowerCase().includes(q) ||
          (t.to_account_name || "").toLowerCase().includes(q) ||
          (t.rent_platform || "").toLowerCase().includes(q) ||
          formatRentPlatformLabel(t.rent_platform).toLowerCase().includes(q) ||
          t.payment_mode.toLowerCase().includes(q) ||
          formatPaymentModeLabel(t.payment_mode).toLowerCase().includes(q)
        );
      });
  }, [
    mergedTransactions,
    query,
    accountFilter,
    typeFilter,
    categoryFilter,
    monthFilter,
  ]);

  const groupedByDay = useMemo(
    () => groupTransactionsByDay(filtered, todayYmd),
    [filtered, todayYmd]
  );

  const activeAssetLabel = useMemo(() => {
    if (accountFilter === "ALL") return null;
    const card = cardById.get(accountFilter);
    if (card) return `${card.card_name} (${card.issuer})`;
    const acc = accountById.get(accountFilter);
    if (acc) return `${acc.account_name} (${acc.bank_name})`;
    return null;
  }, [accountFilter, cardById, accountById]);

  return (
    <div className="space-y-4">
      {/* Focused Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/transactions"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-background/60 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Payments</span>
          </Link>
          <div className="flex items-center gap-2">
            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-brand-400 sm:flex">
              <History className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-foreground sm:text-lg">
                  Payment History
                </h1>
                <Badge tone="neutral">{filtered.length}</Badge>
                {activeAssetLabel && (
                  <Badge tone="info">{activeAssetLabel}</Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Showing {filtered.length} of {transactions.length} recorded
                transaction(s)
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative w-full sm:flex-1 sm:min-w-[180px] sm:max-w-xs">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search category, notes, tags..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Select
          className="flex-1 min-w-[125px] sm:flex-none sm:w-36"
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
          className="flex-1 min-w-[135px] sm:flex-none sm:w-44"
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
        <Select
          aria-label="Filter by card or account"
          className="flex-1 min-w-[155px] sm:flex-none sm:w-48"
          value={accountFilter}
          onChange={(e) => {
            const next = e.target.value;
            triggerSwitch(() => setAccountFilter(next));
          }}
        >
          <option value="ALL">All Cards &amp; Accounts</option>
          {creditCards.length > 0 && (
            <optgroup label="Credit Cards">
              {creditCards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.card_name} ({c.issuer})
                </option>
              ))}
            </optgroup>
          )}
          {debitAccounts.length > 0 && (
            <optgroup label="Bank &amp; Debit Accounts">
              {debitAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.account_name} ({a.bank_name})
                </option>
              ))}
            </optgroup>
          )}
        </Select>
        <Select
          className="flex-1 min-w-[135px] sm:flex-none sm:w-44"
          value={monthFilter}
          onChange={(e) => {
            const next = e.target.value;
            triggerSwitch(() => setMonthFilter(next));
          }}
        >
          <option value="ALL">All Months</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {formatMonthLabel(m)}
            </option>
          ))}
        </Select>
      </div>

      {isSwitching ? (
        <TransactionsResultsSkeleton />
      ) : filtered.length === 0 ? (
        <Card className="rounded-[22px]">
          <CardContent className="py-12 text-center text-xs text-muted-foreground">
            No transactions match the current filters.
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Mobile Chronological List Grouped by Day */}
          <div className="space-y-3 md:hidden">
            {groupedByDay.map((group) => (
              <Card key={group.dateKey} className="rounded-[22px] px-4 py-3">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.label}
                  </h2>
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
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
                    <span>({group.items.length})</span>
                  </div>
                </div>
                <ul className="divide-y divide-border/40">
                  {group.items.map((tx) => {
                    const expanded = openId === tx.id;
                    const last4 = last4ById.get(tx.account_id);
                    const modeLabel = formatPaymentModeLabel(tx.payment_mode);
                    return (
                      <li key={tx.id}>
                        <button
                          type="button"
                          aria-expanded={expanded}
                          onClick={() => setOpenId(expanded ? null : tx.id)}
                          className="flex min-h-[58px] w-full items-center gap-2.5 py-1.5"
                        >
                          <TransactionRowContent
                            tx={tx}
                            last4={last4}
                            timeFormat={timeFormat}
                          />
                        </button>
                        {expanded && (
                          <div className="mb-2 space-y-1.5 rounded-2xl bg-foreground/[0.05] p-3 text-xs text-muted-foreground">
                            <div className="flex flex-wrap items-center gap-1.5">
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
                                  {formatRentPlatformLabel(tx.rent_platform)}
                                </span>
                              )}
                              <span>
                                {tx.category}
                                {tx.account_name ? ` · ${tx.account_name}` : ""}
                                {last4 ? ` (··${last4})` : ""} ·{" "}
                                {formatDate(tx.date)}
                              </span>
                            </div>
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
              </Card>
            ))}
          </div>

          {/* Desktop Focused Table */}
          <Card className="hidden md:block">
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
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {groupedByDay.map((group) => (
                    <Fragment key={group.dateKey}>
                      <tr className="bg-muted/35">
                        <td colSpan={5} className="px-4 py-2">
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
                                      {formatRentPlatformLabel(
                                        tx.rent_platform
                                      )}
                                    </span>
                                  )}
                                  <span>
                                    Base: {formatCurrency(tx.base_rent_amount)}{" "}
                                    · Platform:{" "}
                                    {formatCurrency(tx.platform_fee)} ·
                                    Bank/GST: {formatCurrency(tx.bank_fee_gst)}
                                  </span>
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
                              <div className="flex flex-wrap items-center gap-1.5">
                                {renderTxBankLogo(tx) || (
                                  <PaymentModeIcon
                                    mode={tx.payment_mode}
                                    size="xs"
                                    className="h-5 w-5 rounded-md"
                                  />
                                )}
                                <Badge tone="neutral">
                                  {formatPaymentModeLabel(tx.payment_mode)}
                                </Badge>
                                {tx.account_name && (
                                  <span className="text-foreground/85">
                                    {tx.account_name}
                                    {last4 ? ` ··${last4}` : ""}
                                  </span>
                                )}
                                {!tx.account_name && last4 && (
                                  <span>··{last4}</span>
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
                                  tx.type === "INCOME"
                                    ? "+"
                                    : tx.type === "TRANSFER"
                                      ? ""
                                      : "−"
                                }
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
