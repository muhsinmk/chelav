"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  filterByHomePeriod,
  getHomePeriodLabel,
  type HomePeriod,
} from "@/lib/finance-logic";
import { formatCompactCurrency, formatCurrency, todayISO } from "@/lib/utils";
import type { CreditCard, RewardCashback, Transaction } from "@/types/finance";
import { BankLogo } from "./ui/bank-logo";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "./ui/primitives";

const DONUT_COLORS = [
  "#f4414f",
  "#ff8a1f",
  "#ffc247",
  "#2fd072",
  "#ff9aa5",
  "#9f1239",
  "#8b8587",
];

function formatTrendBucketLabel(key: string, groupByMonth: boolean): string {
  if (groupByMonth && /^\d{4}-\d{2}$/.test(key)) {
    const [y, m] = key.split("-").map(Number);
    return new Intl.DateTimeFormat("en-IN", {
      month: "short",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m - 1, 1)));
  }
  if (!groupByMonth && /^\d{4}-\d{2}-\d{2}$/.test(key)) {
    const [y, m, d] = key.split("-").map(Number);
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m - 1, d)));
  }
  return key;
}

export function DashboardCharts({
  transactions,
  creditCards,
  rewards,
  period = "MONTH",
  periodOffset = 0,
  todayYmd,
  stacked = false,
  bento = false,
}: {
  transactions: Transaction[];
  creditCards: CreditCard[];
  rewards: RewardCashback[];
  period?: HomePeriod;
  periodOffset?: number;
  todayYmd?: string;
  /** Keep one chart per row (used in the dashboard's side column) */
  stacked?: boolean;
  /** Participate in the desktop 12-column Home bento grid while staying stacked on mobile */
  bento?: boolean;
}) {
  const refToday = todayYmd || todayISO();
  const periodLabel = getHomePeriodLabel(period, refToday, periodOffset);
  const periodTx = filterByHomePeriod(
    transactions,
    period,
    refToday,
    periodOffset
  );
  const periodRewards = filterByHomePeriod(
    rewards,
    period,
    refToday,
    periodOffset
  );
  const groupByMonth = period === "YEAR";

  // 1. Cash Flow Trend (by day for Week/Month, by month for Year)
  const flowMap = new Map<
    string,
    { bucket: string; label: string; income: number; outflow: number }
  >();
  for (const tx of periodTx) {
    const key = groupByMonth ? tx.date.slice(0, 7) : tx.date.slice(0, 10);
    if (!key) continue;
    const entry = flowMap.get(key) ?? {
      bucket: key,
      label: formatTrendBucketLabel(key, groupByMonth),
      income: 0,
      outflow: 0,
    };
    if (tx.type === "INCOME") entry.income += tx.amount;
    else if (tx.type === "EXPENSE" || tx.type === "RENT")
      entry.outflow += tx.amount;
    flowMap.set(key, entry);
  }
  const cashFlowData = Array.from(flowMap.values()).sort((a, b) =>
    a.bucket.localeCompare(b.bucket)
  );

  // 2. Category Expense Donut (scoped to active period)
  const catMap = new Map<string, number>();
  for (const tx of periodTx) {
    if (tx.type === "EXPENSE" || tx.type === "RENT") {
      const cat = tx.type === "RENT" ? "Rent & Fees" : tx.category || "Other";
      catMap.set(cat, (catMap.get(cat) ?? 0) + tx.amount);
    }
  }
  const categoryData = Array.from(catMap.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 7);

  // 3. Fee vs. Cashback Comparison (scoped to active period)
  const feeVsRewardMap = new Map<
    string,
    { bucket: string; label: string; fees: number; cashback: number }
  >();
  for (const tx of periodTx) {
    if (tx.type !== "RENT") continue;
    const key = groupByMonth ? tx.date.slice(0, 7) : tx.date.slice(0, 10);
    if (!key) continue;
    const entry = feeVsRewardMap.get(key) ?? {
      bucket: key,
      label: formatTrendBucketLabel(key, groupByMonth),
      fees: 0,
      cashback: 0,
    };
    entry.fees += (tx.platform_fee || 0) + (tx.bank_fee_gst || 0);
    feeVsRewardMap.set(key, entry);
  }
  for (const r of periodRewards) {
    const key = groupByMonth ? r.date.slice(0, 7) : r.date.slice(0, 10);
    if (!key) continue;
    const entry = feeVsRewardMap.get(key) ?? {
      bucket: key,
      label: formatTrendBucketLabel(key, groupByMonth),
      fees: 0,
      cashback: 0,
    };
    entry.cashback += r.reward_value || 0;
    feeVsRewardMap.set(key, entry);
  }
  const feeVsRewardData = Array.from(feeVsRewardMap.values()).sort((a, b) =>
    a.bucket.localeCompare(b.bucket)
  );

  return (
    <div
      className={
        bento
          ? "grid grid-cols-1 gap-4 lg:contents"
          : `grid grid-cols-1 gap-4 ${stacked ? "" : "lg:grid-cols-2"}`
      }
    >
      {/* Cash Flow Trend */}
      <Card
        className={
          bento
            ? "rounded-[24px] lg:col-span-6 lg:row-start-3 lg:h-full"
            : undefined
        }
      >
        <CardHeader>
          <CardTitle>Cash Flow Trend · {periodLabel}</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          {cashFlowData.length === 0 ? (
            <EmptyChart
              message={`No transactions recorded in ${periodLabel}`}
            />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cashFlowData}>
                <defs>
                  <linearGradient id="incGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="outGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f4414f" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#f4414f" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="label" fontSize={12} tickLine={false} />
                <YAxis
                  fontSize={12}
                  tickLine={false}
                  tickFormatter={(v) => formatCompactCurrency(Number(v))}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value ?? 0))}
                  contentStyle={{
                    borderRadius: "14px",
                    color: "hsl(var(--foreground))",
                    border: "1px solid hsl(var(--border))",
                    backgroundColor: "hsl(var(--card))",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Area
                  type="monotone"
                  dataKey="income"
                  name="Income"
                  stroke="#10b981"
                  fill="url(#incGrad)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="outflow"
                  name="Outflow"
                  stroke="#f4414f"
                  fill="url(#outGrad)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Category Expense Donut */}
      <Card
        className={
          bento ? "rounded-[24px] lg:col-span-6 lg:row-start-4" : undefined
        }
      >
        <CardHeader>
          <CardTitle>Category-Wise Spend · {periodLabel}</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          {categoryData.length === 0 ? (
            <EmptyChart message={`No expenses logged in ${periodLabel}`} />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  dataKey="value"
                  nameKey="name"
                  stroke="none"
                  innerRadius={58}
                  outerRadius={88}
                  paddingAngle={3}
                >
                  {categoryData.map((_, idx) => (
                    <Cell
                      key={idx}
                      fill={DONUT_COLORS[idx % DONUT_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value ?? 0))}
                  contentStyle={{
                    borderRadius: "14px",
                    color: "hsl(var(--foreground))",
                    border: "1px solid hsl(var(--border))",
                    backgroundColor: "hsl(var(--card))",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Credit card balances and available limits */}
      <Card
        className={
          bento
            ? "flex flex-col rounded-[24px] lg:col-span-6 lg:row-start-2 lg:h-full"
            : undefined
        }
      >
        <CardHeader className="pb-3">
          <CardTitle>Credit card usage</CardTitle>
          <p className="text-xs text-muted-foreground">
            Outstanding balance and available credit for each card.
          </p>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {creditCards.length === 0 ? (
            <div className="py-6">
              <EmptyChart message="Add a credit card to track its balance and available credit." />
            </div>
          ) : (
            [...creditCards]
              .sort((a, b) => {
                if (a.status !== b.status)
                  return a.status === "ACTIVE" ? -1 : 1;
                const aPct =
                  a.credit_limit > 0 ? a.used_amount / a.credit_limit : -1;
                const bPct =
                  b.credit_limit > 0 ? b.used_amount / b.credit_limit : -1;
                return bPct - aPct || a.card_name.localeCompare(b.card_name);
              })
              .map((card) => {
                const used = Math.max(0, card.used_amount);
                const limit = Math.max(0, card.credit_limit);
                const pct = limit > 0 ? (used / limit) * 100 : null;
                const available = Math.max(0, limit - used);
                const overLimit = Math.max(0, used - limit);
                const barColor =
                  pct === null
                    ? "bg-secondary"
                    : pct >= 70
                      ? "bg-rose-500"
                      : pct >= 30
                        ? "bg-amber-500"
                        : "bg-emerald-500";
                return (
                  <div
                    key={card.id}
                    className="rounded-2xl border border-border/60 bg-background/35 p-3.5 sm:p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <BankLogo
                          logoKey={card.logo_key}
                          hint={`${card.issuer} ${card.card_name}`}
                          kind="card"
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">
                            {card.card_name}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {card.issuer}
                            {card.last4 ? ` ··${card.last4}` : ""}
                          </p>
                        </div>
                      </div>
                      <Badge
                        tone={
                          card.status === "FROZEN"
                            ? "neutral"
                            : pct !== null && pct >= 70
                              ? "danger"
                              : pct !== null && pct >= 30
                                ? "warning"
                                : "success"
                        }
                      >
                        {card.status === "FROZEN"
                          ? "Frozen"
                          : pct === null
                            ? "Limit not set"
                            : `${pct.toFixed(0)}% used`}
                      </Badge>
                    </div>
                    <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
                      <span className="font-semibold tabular-nums text-foreground">
                        {formatCurrency(used)}{" "}
                        <span className="font-normal text-muted-foreground">
                          used
                        </span>
                      </span>
                      {pct !== null ? (
                        <span className="tabular-nums text-muted-foreground">
                          {overLimit > 0
                            ? `${formatCurrency(overLimit)} over limit`
                            : `${formatCurrency(available)} available`}
                          <span className="opacity-70">
                            {" "}
                            · {formatCurrency(limit)} limit
                          </span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          Add a credit limit to see available credit.
                        </span>
                      )}
                    </div>
                    {pct !== null && (
                      <div
                        className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-secondary"
                        role="progressbar"
                        aria-label={`${card.card_name} credit used`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.min(100, Math.round(pct))}
                      >
                        <div
                          className={`h-full rounded-full transition-all ${barColor}`}
                          style={{
                            width: `${Math.min(100, Math.max(0, pct))}%`,
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })
          )}
        </CardContent>
      </Card>

      {/* Fee vs Cashback Comparison */}
      <Card
        className={
          bento ? "rounded-[24px] lg:col-span-6 lg:row-start-4" : undefined
        }
      >
        <CardHeader>
          <CardTitle>Rent & Bank Fees vs. Cashback · {periodLabel}</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          {feeVsRewardData.length === 0 ? (
            <EmptyChart message={`No rent fees or rewards in ${periodLabel}`} />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={feeVsRewardData}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="label" fontSize={12} tickLine={false} />
                <YAxis
                  fontSize={12}
                  tickLine={false}
                  tickFormatter={(v) => formatCompactCurrency(Number(v))}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value ?? 0))}
                  contentStyle={{
                    borderRadius: "14px",
                    color: "hsl(var(--foreground))",
                    border: "1px solid hsl(var(--border))",
                    backgroundColor: "hsl(var(--card))",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar
                  dataKey="fees"
                  name="Rent & Bank Fees"
                  fill="#f4414f"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="cashback"
                  name="Cashback & Rewards"
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
      {message}
    </div>
  );
}
