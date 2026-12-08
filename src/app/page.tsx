import dynamicImport from "next/dynamic";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarClock,
  CreditCard as CardIcon,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import {
  BalanceHero,
  CardActions,
  PromoCarousel,
  type PromoSlide,
} from "@/components/home/home-hero";
import { InsightsPanel } from "@/components/home/insights-panel";
import { RecentTransactions } from "@/components/home/recent-transactions";
import { Card, Skeleton } from "@/components/ui/primitives";

const DashboardCharts = dynamicImport(
  () => import("@/components/dashboard-charts").then((m) => m.DashboardCharts),
  {
    loading: () => (
      <Card className="rounded-[24px] p-5">
        <Skeleton className="h-56 w-full" />
      </Card>
    ),
  }
);
import { requirePageAuth } from "@/lib/auth";
import {
  computeMonthlyBudgetProgress,
  getPrimaryCreditCard,
  getUpcomingBillsNext7Days,
} from "@/lib/finance-logic";
import { getFinanceSnapshot } from "@/lib/data";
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

  const upcoming7Days = getUpcomingBillsNext7Days(snapshot);
  const upcomingTotal = upcoming7Days.reduce((s, b) => s + b.amount, 0);
  const budgetAlerts = computeMonthlyBudgetProgress(
    snapshot.budgets,
    snapshot.transactions
  ).filter((b) => b.status !== "OK");

  const recentTx = [...snapshot.transactions]
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at)
    )
    .slice(0, 4);

  const primaryCard = getPrimaryCreditCard(snapshot.creditCards);
  const bestRewardCard = [...snapshot.creditCards].sort(
    (a, b) => b.reward_rate_pct - a.reward_rate_pct
  )[0];
  const rewardsEarned = snapshot.rewards.reduce(
    (s, r) => s + (r.reward_value || 0),
    0
  );

  const slides: PromoSlide[] = [];
  if (
    snapshot.creditCards.length === 0 &&
    snapshot.debitAccounts.length === 0
  ) {
    slides.push({
      id: "welcome",
      icon: "wallet",
      title: "Welcome to Chelav",
      subtitle: "Add a bank account to get started",
      href: "/accounts",
    });
  }
  if (budgetAlerts.length > 0) {
    const worst = [...budgetAlerts].sort(
      (a, b) => b.utilizationPct - a.utilizationPct
    )[0];
    slides.push({
      id: "budget",
      icon: "alert",
      title: `${worst.category} budget at ${worst.utilizationPct.toFixed(0)}%`,
      subtitle: `${formatCurrency(worst.spent)} of ${formatCurrency(worst.monthlyLimit)} this month${
        budgetAlerts.length > 1 ? ` · +${budgetAlerts.length - 1} more` : ""
      }`,
      href: "/reports",
    });
  }
  slides.push(
    {
      id: "rewards",
      icon: "gift",
      title:
        bestRewardCard && bestRewardCard.reward_rate_pct > 0
          ? `${bestRewardCard.reward_rate_pct}% rewards on ${bestRewardCard.card_name}`
          : "Track every cashback",
      subtitle:
        rewardsEarned > 0
          ? `${formatCurrency(rewardsEarned)} earned so far`
          : "Log cashback, points and gift cards",
      href: "/rewards",
    },
    {
      id: "bills",
      icon: "calendar",
      title:
        upcoming7Days.length > 0
          ? `${formatCurrency(upcomingTotal)} due this week`
          : "No bills due this week",
      subtitle:
        upcoming7Days.length > 0
          ? `${upcoming7Days.length} bill(s), EMI(s) or renewal(s)`
          : "Cards, EMIs and renewals show up here",
      href: "/subscriptions",
    },
    {
      id: "reports",
      icon: "chart",
      title: "Reports & budgets",
      subtitle: "See where your money goes",
      href: "/reports",
    }
  );

  const stats = [
    {
      label: "Cash flow",
      value: formatCurrency(totalIncome - totalOutflow),
      hint: `In ${formatCurrency(totalIncome)} · Out ${formatCurrency(totalOutflow)}`,
      icon: ArrowUpRight,
    },
    {
      label: "Card spend",
      value: formatCurrency(totalCreditUsed),
      hint: `Available ${formatCurrency(totalCreditAvailable)}`,
      icon: CardIcon,
    },
    {
      label: "Liquid balance",
      value: formatCurrency(totalLiquidBalance),
      hint: `${snapshot.debitAccounts.length} bank / wallet account(s)`,
      icon: Wallet,
    },
    {
      label: "Due in 7 days",
      value: formatCurrency(upcomingTotal),
      hint: `${upcoming7Days.length} scheduled`,
      icon: CalendarClock,
    },
  ];

  return (
    <AppShell
      creditCards={snapshot.creditCards}
      debitAccounts={snapshot.debitAccounts}
    >
      <div className="mx-auto grid w-full max-w-none grid-cols-1 gap-[22px] lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)] lg:items-start">
        <div className="min-w-0 space-y-[22px]">
          <BalanceHero
            spendable={totalLiquidBalance}
            creditAvailable={totalCreditAvailable}
            cashFlow={totalIncome - totalOutflow}
          />
          <CardActions card={primaryCard} />
          <PromoCarousel slides={slides} />
          <RecentTransactions
            transactions={recentTx}
            creditCards={snapshot.creditCards}
            debitAccounts={snapshot.debitAccounts}
          />
        </div>

        <InsightsPanel>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {stats.map(({ label, value, hint, icon: Icon }) => (
              <Card key={label} className="min-w-0 p-3 sm:p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs text-muted-foreground">
                    {label}
                  </p>
                  <Icon className="h-4 w-4 shrink-0 text-brand-400" />
                </div>
                <p className="mt-2 break-words text-base font-bold tracking-tight tabular-nums sm:text-xl">
                  {value}
                </p>
                <p className="mt-1 text-[11px] leading-snug text-muted-foreground tabular-nums">
                  {hint}
                </p>
              </Card>
            ))}
          </div>

          <Card className="rounded-[24px] p-[18px]">
            <h2 className="text-[17px] font-semibold">Upcoming</h2>
            {upcoming7Days.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No bills, EMIs, or renewals due in the next 7 days.
              </p>
            ) : (
              <div className="mt-1 divide-y divide-border">
                {upcoming7Days.map((item) => (
                  <div
                    key={`${item.kind}-${item.id}`}
                    className="flex items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.title}</p>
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
            <Link
              href="/reports"
              className="mt-2 block text-sm font-medium text-brand-400"
            >
              Reports &amp; budgets
            </Link>
          </Card>

          <DashboardCharts
            transactions={snapshot.transactions}
            creditCards={snapshot.creditCards}
            rewards={snapshot.rewards}
            stacked
          />
        </InsightsPanel>
      </div>
    </AppShell>
  );
}
