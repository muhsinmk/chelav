import Link from "next/link";
import {
  ArrowRightLeft,
  Banknote,
  Car,
  ArrowDownToLine,
  Film,
  GraduationCap,
  HeartPulse,
  House,
  Landmark,
  type LucideIcon,
  Receipt,
  Repeat,
  ShoppingBag,
  ShoppingBasket,
  Utensils,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { CreditCard, DebitAccount, Transaction } from "@/types/finance";
import { Card } from "../ui/primitives";

const LOCALE = process.env.NEXT_PUBLIC_LOCALE || "en-IN";
const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || "INR";
const TIME_ZONE = process.env.NEXT_PUBLIC_TIMEZONE || "Asia/Kolkata";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "Food & Dining": Utensils,
  Groceries: ShoppingBasket,
  "Utilities & Bills": Zap,
  Shopping: ShoppingBag,
  "Travel & Fuel": Car,
  "Health & Medical": HeartPulse,
  Entertainment: Film,
  Education: GraduationCap,
  "Loan EMI": Landmark,
  Subscription: Repeat,
  Rent: House,
  Salary: Banknote,
};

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
  const Icon = income
    ? ArrowDownToLine
    : transfer
      ? ArrowRightLeft
      : (CATEGORY_ICONS[tx.category] ?? Receipt);

  return (
    <>
      <span
        className={cn(
          "flex h-[37px] w-[37px] shrink-0 items-center justify-center rounded-[11px] bg-foreground/[0.07]",
          income ? "text-emerald-400" : "text-muted-foreground"
        )}
      >
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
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
            income && "text-emerald-400"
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
