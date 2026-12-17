import Link from "next/link";
import { formatPaymentModeLabel } from "@/lib/finance-logic";
import { cn, getTransactionAmountClass } from "@/lib/utils";
import type { CreditCard, DebitAccount, Transaction } from "@/types/finance";
import { CategoryIcon } from "../ui/category-icon";
import { CurrencyAmount } from "../ui/currency";
import { type TimeFormat, useTimeFormat } from "../ui/time-format-store";
import { Card } from "../ui/primitives";

const LOCALE = process.env.NEXT_PUBLIC_LOCALE || "en-IN";
const TIME_ZONE = process.env.NEXT_PUBLIC_TIMEZONE || "Asia/Kolkata";

function formatWhen(tx: Transaction, timeFormat: "12H" | "24H") {
  const day = new Date(`${tx.date}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return tx.date;
  const dateText = day.toLocaleDateString(LOCALE, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const created = new Date(tx.created_at);
  // Only show a time when the entry was logged on the transaction's own day
  const sameDay =
    !Number.isNaN(created.getTime()) &&
    created.toLocaleDateString("en-CA", { timeZone: TIME_ZONE }) === tx.date;
  if (!sameDay) return dateText;
  const time = created.toLocaleTimeString(LOCALE, {
    hour: timeFormat === "12H" ? "numeric" : "2-digit",
    minute: "2-digit",
    hour12: timeFormat === "12H",
    timeZone: TIME_ZONE,
  });
  return `${dateText} • ${time}`;
}

/** Icon, title, time and amount: the row style from the Home screen. */
export function TransactionRowContent({
  tx,
  last4,
  timeFormat,
}: {
  tx: Transaction;
  last4?: string;
  timeFormat: TimeFormat;
}) {
  const income = tx.type === "INCOME";
  const transfer = tx.type === "TRANSFER";

  return (
    <>
      <span
        className={cn(
          "flex h-[37px] w-[37px] shrink-0 items-center justify-center rounded-[11px] bg-foreground/[0.07]",
          income ? "text-emerald-400" : "text-muted-foreground"
        )}
      >
        <CategoryIcon
          categoryName={tx.category}
          group={tx.type}
          className="h-[18px] w-[18px]"
        />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-sm font-medium">
          {tx.notes || tx.category}
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="shrink-0">{formatWhen(tx, timeFormat)}</span>
          {tx.pending_sync && (
            <span
              className={cn(
                "shrink-0 rounded-md px-1.5 py-[1px] text-[10px] font-semibold",
                tx.pending_status === "FAILED"
                  ? "bg-rose-500/15 text-rose-500"
                  : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
              )}
            >
              {tx.pending_status === "FAILED" ? "Sync failed" : "Pending sync"}
            </span>
          )}
          <span className="shrink-0 rounded-md bg-foreground/[0.08] px-1.5 py-[1px] text-[10px] font-medium text-foreground/85">
            {formatPaymentModeLabel(tx.payment_mode)}
          </span>
          {(tx.account_name || last4) && (
            <span className="truncate">
              {tx.account_name}
              {last4 ? ` ··${last4}` : ""}
            </span>
          )}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <CurrencyAmount
          value={tx.amount}
          prefix={income ? "+" : transfer ? "" : "−"}
          fixedDecimals
          className={cn(
            "block text-sm font-medium",
            getTransactionAmountClass(tx.type)
          )}
        />
      </span>
    </>
  );
}

export interface TodayTransactionSummary {
  count: number;
  spent: number;
  income: number;
}

export function RecentTransactions({
  transactions,
  creditCards,
  debitAccounts,
  periodLabel,
  todaySummary,
  className,
}: {
  transactions: Transaction[];
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
  periodLabel?: string;
  todaySummary?: TodayTransactionSummary;
  className?: string;
}) {
  const [timeFormat] = useTimeFormat();
  const last4ById = new Map(
    [...creditCards, ...debitAccounts].map((a) => [a.id, a.last4])
  );
  return (
    <Card className={cn("rounded-[24px] px-4 pb-3 pt-4", className)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="text-[15px] font-semibold">Transactions</h2>
          {periodLabel && (
            <span className="truncate rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {periodLabel}
            </span>
          )}
        </div>
        <Link
          href="/transactions"
          className="shrink-0 text-[13px] text-brand-400"
        >
          See all
        </Link>
      </div>

      {todaySummary && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-border/60 bg-foreground/[0.03] px-3 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
            <span className="font-medium text-foreground/90">Today</span>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              · {todaySummary.count}{" "}
              {todaySummary.count === 1 ? "entry" : "entries"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
            {todaySummary.income > 0 && (
              <span
                className={cn(
                  "text-[11px] font-medium",
                  getTransactionAmountClass("INCOME")
                )}
              >
                In <CurrencyAmount value={todaySummary.income} prefix="+" />
              </span>
            )}
            <span
              className={cn(
                "text-xs font-semibold",
                todaySummary.spent > 0
                  ? getTransactionAmountClass("EXPENSE")
                  : "text-muted-foreground"
              )}
            >
              {todaySummary.income > 0 ? "Out " : ""}
              <CurrencyAmount
                value={todaySummary.spent}
                prefix={todaySummary.spent > 0 ? "−" : ""}
                fixedDecimals
              />
            </span>
          </div>
        </div>
      )}

      {transactions.length === 0 ? (
        <p className="py-8 text-center text-[11px] text-muted-foreground">
          No transactions{periodLabel ? ` in ${periodLabel}` : " yet"}. Tap
          &ldquo;Expense&rdquo; to log one.
        </p>
      ) : (
        <ul className="mt-1">
          {transactions.map((tx) => (
            <li
              key={tx.id}
              className="flex min-h-[56px] items-center gap-2.5 py-1"
            >
              <TransactionRowContent
                tx={tx}
                last4={last4ById.get(tx.account_id)}
                timeFormat={timeFormat}
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
