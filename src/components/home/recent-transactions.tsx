import Link from "next/link";
import { cn, getTransactionAmountClass } from "@/lib/utils";
import type { CreditCard, DebitAccount, Transaction } from "@/types/finance";
import { CategoryIcon } from "../ui/category-icon";
import { Card } from "../ui/primitives";

const LOCALE = process.env.NEXT_PUBLIC_LOCALE || "en-IN";
const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || "INR";
const TIME_ZONE = process.env.NEXT_PUBLIC_TIMEZONE || "Asia/Kolkata";

function formatWhen(tx: Transaction) {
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
  const time = created.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  });
  return `${dateText} • ${time}`;
}

/** Icon, title, time and amount: the row style from the Home screen. */
export function TransactionRowContent({
  tx,
  last4,
}: {
  tx: Transaction;
  last4?: string;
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
        <span className="block truncate text-[11px] text-muted-foreground">
          {formatWhen(tx)}
          {last4 && <span className="ml-2">·· {last4}</span>}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span
          className={cn(
            "block text-sm font-medium tabular-nums",
            getTransactionAmountClass(tx.type)
          )}
        >
          {income ? "+" : transfer ? "" : "−"}
          {amountFormat.format(tx.amount)} {CURRENCY}
        </span>
        <span className="block text-[11px] text-muted-foreground">
          {income ? "Successful" : "Cleared"}
        </span>
      </span>
    </>
  );
}

const amountFormat = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function RecentTransactions({
  transactions,
  creditCards,
  debitAccounts,
}: {
  transactions: Transaction[];
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
}) {
  const last4ById = new Map(
    [...creditCards, ...debitAccounts].map((a) => [a.id, a.last4])
  );
  return (
    <Card className="rounded-[22px] px-4 pb-2 pt-3.5">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">Transactions</h2>
        <Link href="/transactions" className="text-[13px] text-brand-400">
          See all
        </Link>
      </div>

      {transactions.length === 0 ? (
        <p className="py-8 text-center text-[11px] text-muted-foreground">
          No transactions yet. Tap &ldquo;Expense&rdquo; to log your first one.
        </p>
      ) : (
        <ul className="mt-1">
          {transactions.map((tx) => (
            <li key={tx.id} className="flex h-[53px] items-center gap-2.5">
              <TransactionRowContent
                tx={tx}
                last4={last4ById.get(tx.account_id)}
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
