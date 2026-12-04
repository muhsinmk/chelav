import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CreditCard as CardIcon,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { DashboardCharts } from "@/components/dashboard-charts";
import { BankLogo } from "@/components/ui/bank-logo";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/primitives";
import { requirePageAuth } from "@/lib/auth";
import {
  computeMonthlyBudgetProgress,
  getCreditCardDueReminders,
  getUpcomingBillsNext7Days,
} from "@/lib/finance-logic";
import { getFinanceSnapshot } from "@/lib/sheets";
import { formatCurrency, formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  await requirePageAuth();
  const snapshot = await getFinanceSnapshot();

  const totalIncome = snapshot.transactions
    .filter((t) => t.type === "INCOME")
    .reduce((s, t) => s + t.amount, 0);

  const totalOutflow = snapshot.transactions
    .filter((t) => t.type === "EXPENSE" || t.type === "RENT")
    .reduce((s, t) => s + t.amount, 0);

  const totalCreditUsed = snapshot.creditCards.reduce(
    (s, c) => s + c.used_amount,
    0
  );
  const totalCreditAvailable = snapshot.creditCards.reduce(
    (s, c) => s + c.available_balance,
    0
  );

  const totalLiquidBalance = snapshot.debitAccounts.reduce(
    (s, a) => s + a.current_balance,
    0
  );

  const dueReminders = getCreditCardDueReminders(snapshot.creditCards);
  const upcoming7Days = getUpcomingBillsNext7Days(snapshot);
  const upcomingTotal = upcoming7Days.reduce((s, b) => s + b.amount, 0);
  const budgetAlerts = computeMonthlyBudgetProgress(
    snapshot.budgets,
    snapshot.transactions
  ).filter((b) => b.status !== "OK");

  const recentTx = [...snapshot.transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  const cardById = new Map(snapshot.creditCards.map((c) => [c.id, c]));
  const accountById = new Map(snapshot.debitAccounts.map((a) => [a.id, a]));

  return (
    <AppShell
      creditCards={snapshot.creditCards}
      debitAccounts={snapshot.debitAccounts}
    >
      <div className="space-y-6">
        {/* Credit Card Due Date Countdown Banner */}
        {dueReminders.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
            <span className="text-xs font-medium text-foreground">
              Upcoming Card Bills:
            </span>
            {dueReminders.map((r) => {
              const remCard = cardById.get(r.cardId);
              return (
                <Badge
                  key={r.cardId}
                  className="gap-1.5"
                  tone={
                    r.urgency === "OVERDUE" || r.urgency === "CRITICAL"
                      ? "danger"
                      : r.urgency === "SOON"
                        ? "warning"
                        : "info"
                  }
                >
                  <BankLogo
                    logoKey={remCard?.logo_key}
                    hint={
                      remCard
                        ? `${remCard.issuer} ${remCard.card_name}`
                        : r.cardName
                    }
                    kind="card"
                    size="xs"
                    className="h-4 w-6 rounded"
                  />
                  {r.cardName} (••{r.last4}) —{" "}
                  {r.daysLeft === 0
                    ? "Due today"
                    : r.daysLeft === 1
                      ? "Due in 1 day"
                      : `Due in ${r.daysLeft} days`}{" "}
                  ({formatCurrency(r.usedAmount)})
                </Badge>
              );
            })}
          </div>
        )}

        {/* Monthly Budget Alert Banner */}
        {budgetAlerts.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/5 px-4 py-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
            <span className="text-xs font-medium text-foreground">
              Budget Alerts (This Month):
            </span>
            {budgetAlerts.map((b) => (
              <Badge
                key={b.id}
                tone={b.status === "OVER" ? "danger" : "warning"}
              >
                {b.category}: {formatCurrency(b.spent)} /{" "}
                {formatCurrency(b.monthlyLimit)} ({b.utilizationPct.toFixed(0)}
                %)
              </Badge>
            ))}
            <Link
              href="/reports"
              className="ml-auto text-xs font-medium text-indigo-500 hover:underline"
            >
              Manage budgets
            </Link>
          </div>
        )}

        {/* Onboarding Quick-Start Banner (shown on fresh ledger) */}
        {snapshot.creditCards.length === 0 &&
          snapshot.debitAccounts.length === 0 && (
            <Card className="border-indigo-500/30 bg-gradient-to-r from-indigo-500/10 via-indigo-500/5 to-transparent">
              <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">
                    Welcome to FinLedger
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Start by adding a bank account or credit card so
                    transactions sync directly with your balances.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/accounts"
                    className="inline-flex h-9 items-center rounded-xl bg-primary px-3.5 text-xs font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
                  >
                    Add Bank Account
                  </Link>
                  <Link
                    href="/cards"
                    className="inline-flex h-9 items-center rounded-xl border border-border bg-card px-3.5 text-xs font-medium text-foreground hover:bg-accent"
                  >
                    Add Credit Card
                  </Link>
                </div>
              </CardContent>
            </Card>
          )}

        {/* Executive KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Cash Flow (Income vs. Outflow)
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
                <ArrowUpRight className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tracking-tight tabular-nums">
                {formatCurrency(totalIncome - totalOutflow)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                In: {formatCurrency(totalIncome)} · Out:{" "}
                {formatCurrency(totalOutflow)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Credit Card Used vs. Available
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-500">
                <CardIcon className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tracking-tight tabular-nums">
                {formatCurrency(totalCreditUsed)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                Available Limit: {formatCurrency(totalCreditAvailable)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Total Liquid Balance
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-500">
                <Wallet className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tracking-tight tabular-nums">
                {formatCurrency(totalLiquidBalance)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Across {snapshot.debitAccounts.length} bank / wallet accounts
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Upcoming Bills / EMIs (7 Days)
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500">
                <CalendarClock className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tracking-tight tabular-nums">
                {formatCurrency(upcomingTotal)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {upcoming7Days.length} scheduled obligation(s)
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Interactive Charts */}
        <DashboardCharts
          transactions={snapshot.transactions}
          creditCards={snapshot.creditCards}
          rewards={snapshot.rewards}
        />

        {/* Bottom Grid: Upcoming 7 Days & Recent Transactions */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>
                Upcoming Bills, EMIs & Renewals (Next 7 Days)
              </CardTitle>
            </CardHeader>
            <CardContent>
              {upcoming7Days.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No bills, EMIs, or renewals due in the next 7 days.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {upcoming7Days.map((item) => (
                    <div
                      key={`${item.kind}-${item.id}`}
                      className="flex items-center justify-between py-3 text-sm"
                    >
                      <div>
                        <p className="font-medium">{item.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(item.dueDate)} ·{" "}
                          {item.daysLeft === 0
                            ? "Due today"
                            : `In ${item.daysLeft}d`}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(item.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Recent Transactions</CardTitle>
              <Link
                href="/transactions"
                className="text-xs font-medium text-indigo-500 hover:underline"
              >
                View all
              </Link>
            </CardHeader>
            <CardContent>
              {recentTx.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No transactions yet. Click &ldquo;+ Add Transaction&rdquo; to
                  log one.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {recentTx.map((tx) => {
                    const isInc = tx.type === "INCOME";
                    const linkedCard = cardById.get(tx.account_id);
                    const linkedAcc = accountById.get(tx.account_id);
                    const logoHint = linkedCard
                      ? `${linkedCard.issuer} ${linkedCard.card_name}`
                      : linkedAcc
                        ? `${linkedAcc.bank_name} ${linkedAcc.account_name}`
                        : tx.account_name;
                    const logoKey = linkedCard?.logo_key ?? linkedAcc?.logo_key;
                    const hasAccountHint = Boolean(
                      linkedCard || linkedAcc || tx.account_name
                    );
                    return (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between py-3 text-sm"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                              isInc
                                ? "bg-emerald-500/10 text-emerald-500"
                                : "bg-secondary text-muted-foreground"
                            }`}
                          >
                            {isInc ? (
                              <ArrowDownLeft className="h-4 w-4" />
                            ) : (
                              <ArrowUpRight className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {tx.category}
                              {tx.type === "RENT" && (
                                <span className="ml-1.5 text-[11px] text-indigo-500">
                                  (Fee:{" "}
                                  {formatCurrency(
                                    tx.platform_fee + tx.bank_fee_gst
                                  )}
                                  )
                                </span>
                              )}
                            </p>
                            <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                              <span>{formatDate(tx.date)} ·</span>
                              {hasAccountHint && (
                                <BankLogo
                                  logoKey={logoKey}
                                  hint={logoHint}
                                  kind={
                                    tx.payment_mode === "CREDIT_CARD" ||
                                    linkedCard
                                      ? "card"
                                      : "bank"
                                  }
                                  size="xs"
                                  className="h-4 w-7 rounded"
                                />
                              )}
                              <span className="truncate">
                                {tx.account_name || tx.payment_mode}
                              </span>
                            </p>
                          </div>
                        </div>
                        <span
                          className={`font-semibold tabular-nums ${
                            isInc ? "text-emerald-500" : "text-foreground"
                          }`}
                        >
                          {isInc ? "+" : "-"}
                          {formatCurrency(tx.amount)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
