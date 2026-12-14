"use client";

import dynamicImport from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CreditCard as CardIcon,
  Wallet,
} from "lucide-react";
import {
  computeMonthlyBudgetProgress,
  filterByHomePeriod,
  getHomePeriodLabel,
  getPrimaryCreditCard,
  getUpcomingBillsNext7Days,
  type HomePeriod,
} from "@/lib/finance-logic";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import type { FinanceSnapshot } from "@/types/finance";
import { useMergedPendingTransactions } from "../offline-sync";
import { Card, Skeleton } from "../ui/primitives";
import { useOptionSwitchSkeleton } from "../ui/use-option-skeleton";
import {
  BalanceHero,
  CardActions,
  PromoCarousel,
  type PromoSlide,
} from "./home-hero";
import { useHomePeriod } from "./home-period-store";
import { InsightsPanel } from "./insights-panel";
import { RecentTransactions } from "./recent-transactions";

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

const HOME_PERIOD_OPTIONS: { value: HomePeriod; label: string }[] = [
  { value: "WEEK", label: "Week" },
  { value: "MONTH", label: "Month" },
  { value: "YEAR", label: "Year" },
];

export function HomeDashboard({
  snapshot,
  todayYmd,
}: {
  snapshot: FinanceSnapshot;
  todayYmd: string;
}) {
  const [period, setPeriod] = useHomePeriod();
  const [periodOffset, setPeriodOffset] = useState(0);
  const { isSwitching, triggerSwitch } = useOptionSwitchSkeleton(140);
  const mergedTransactions = useMergedPendingTransactions(
    snapshot.transactions,
    snapshot.creditCards,
    snapshot.debitAccounts
  );

  const rawPeriodLabel = getHomePeriodLabel(period, todayYmd, periodOffset);
  const periodLabel =
    period === "MONTH"
      ? rawPeriodLabel.replace(/^[A-Za-z]+/, (month) => month.slice(0, 3))
      : rawPeriodLabel;

  const periodTx = useMemo(
    () =>
      filterByHomePeriod(mergedTransactions, period, todayYmd, periodOffset),
    [mergedTransactions, period, todayYmd, periodOffset]
  );

  const periodRewards = useMemo(
    () => filterByHomePeriod(snapshot.rewards, period, todayYmd, periodOffset),
    [snapshot.rewards, period, todayYmd, periodOffset]
  );

  const { totalIncome, totalOutflow } = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const t of periodTx) {
      if (t.type === "INCOME") inflow += t.amount;
      else if (t.type === "EXPENSE" || t.type === "RENT") outflow += t.amount;
    }
    return { totalIncome: inflow, totalOutflow: outflow };
  }, [periodTx]);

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

  const upcoming7Days = useMemo(
    () => getUpcomingBillsNext7Days(snapshot),
    [snapshot]
  );
  const upcomingTotal = upcoming7Days.reduce((s, b) => s + b.amount, 0);

  const budgetAlerts = useMemo(
    () =>
      computeMonthlyBudgetProgress(
        snapshot.budgets,
        snapshot.transactions
      ).filter((b) => b.status !== "OK"),
    [snapshot.budgets, snapshot.transactions]
  );

  const recentTx = useMemo(
    () =>
      [...periodTx]
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) ||
            b.created_at.localeCompare(a.created_at)
        )
        .slice(0, 4),
    [periodTx]
  );

  const todaySummary = useMemo(() => {
    let count = 0;
    let spent = 0;
    let income = 0;
    for (const t of mergedTransactions) {
      if (t.date !== todayYmd) continue;
      count += 1;
      if (t.type === "EXPENSE" || t.type === "RENT") spent += t.amount;
      else if (t.type === "INCOME") income += t.amount;
    }
    return { count, spent, income };
  }, [mergedTransactions, todayYmd]);

  const primaryCard = getPrimaryCreditCard(snapshot.creditCards);
  const orderedCards = useMemo(() => {
    return [...snapshot.creditCards].sort((a, b) => {
      if (a.id === primaryCard?.id) return -1;
      if (b.id === primaryCard?.id) return 1;
      if (a.status !== b.status) return a.status === "ACTIVE" ? -1 : 1;
      return a.card_name.localeCompare(b.card_name);
    });
  }, [snapshot.creditCards, primaryCard?.id]);
  const bestRewardCard = [...snapshot.creditCards].sort(
    (a, b) => b.reward_rate_pct - a.reward_rate_pct
  )[0];
  const rewardsEarned = periodRewards.reduce(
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
      href: "/budgets",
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
          ? `${formatCurrency(rewardsEarned)} earned (${periodLabel})`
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

  const periodNoun =
    period === "WEEK" ? "Week" : period === "YEAR" ? "Year" : "Month";

  const stats = [
    {
      label: `Cash flow · ${periodNoun}`,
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
    <div className="mx-auto grid w-full max-w-none grid-cols-1 gap-[22px] lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)] lg:items-start">
      <div className="min-w-0 space-y-[22px]">
        <div className="space-y-3">
          <BalanceHero
            spendable={totalLiquidBalance}
            creditAvailable={totalCreditAvailable}
            cashFlow={totalIncome - totalOutflow}
            periodLabel={periodLabel}
          />
          <div className="flex flex-nowrap items-center justify-center gap-1">
            <div
              role="group"
              aria-label="Home overview period"
              className="glass inline-flex items-center gap-1 rounded-full p-1"
            >
              {HOME_PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={period === opt.value}
                  onClick={() => {
                    if (opt.value !== period || periodOffset !== 0) {
                      triggerSwitch(() => {
                        setPeriod(opt.value);
                        setPeriodOffset(0);
                      });
                    }
                  }}
                  className={cn(
                    "rounded-full px-3 py-1 text-[11px] font-semibold transition-all",
                    period === opt.value
                      ? "btn-red"
                      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="glass inline-flex items-center gap-0.5 rounded-full px-1 py-1">
              <button
                type="button"
                aria-label={
                  period === "YEAR"
                    ? "Previous year"
                    : period === "WEEK"
                      ? "Previous week"
                      : "Previous month"
                }
                title="Previous period"
                onClick={() =>
                  triggerSwitch(() => setPeriodOffset((o) => o - 1))
                }
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[3.5rem] px-1 text-center text-[11px] font-medium text-foreground/90 tabular-nums">
                {periodLabel}
              </span>
              <button
                type="button"
                aria-label={
                  period === "YEAR"
                    ? "Next year"
                    : period === "WEEK"
                      ? "Next week"
                      : "Next month"
                }
                title="Next period"
                disabled={periodOffset >= 0}
                onClick={() =>
                  triggerSwitch(() =>
                    setPeriodOffset((o) => Math.min(0, o + 1))
                  )
                }
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-35"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <CardActions cards={orderedCards} />
        <PromoCarousel slides={slides} />

        {isSwitching ? (
          <Card className="rounded-[22px] p-4 space-y-3" aria-busy="true">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3.5 w-14 rounded-full" />
            </div>
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="flex items-center gap-3 py-1.5">
                <Skeleton className="h-9 w-9 shrink-0 rounded-[11px]" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3 w-20" />
                </div>
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </Card>
        ) : (
          <RecentTransactions
            transactions={recentTx}
            creditCards={snapshot.creditCards}
            debitAccounts={snapshot.debitAccounts}
            periodLabel={periodLabel}
            todaySummary={todaySummary}
          />
        )}
      </div>

      <InsightsPanel>
        {isSwitching ? (
          <div className="space-y-4" aria-busy="true">
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Card key={idx} className="p-3 sm:p-4 space-y-2">
                  <Skeleton className="h-3.5 w-20" />
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className="h-3 w-28" />
                </Card>
              ))}
            </div>
            <Card className="rounded-[24px] p-5">
              <Skeleton className="h-56 w-full rounded-2xl" />
            </Card>
          </div>
        ) : (
          <>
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
              transactions={mergedTransactions}
              creditCards={snapshot.creditCards}
              rewards={snapshot.rewards}
              period={period}
              periodOffset={periodOffset}
              todayYmd={todayYmd}
              stacked
            />
          </>
        )}
      </InsightsPanel>
    </div>
  );
}
