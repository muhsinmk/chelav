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
import { Card, CardContent, CardHeader, CardTitle } from "./ui/primitives";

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
}: {
  transactions: Transaction[];
  creditCards: CreditCard[];
  rewards: RewardCashback[];
  period?: HomePeriod;
  periodOffset?: number;
  todayYmd?: string;
  /** Keep one chart per row (used in the dashboard's side column) */
  stacked?: boolean;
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
      className={`grid grid-cols-1 gap-4 ${stacked ? "" : "lg:grid-cols-2"}`}
    >
      {/* Cash Flow Trend */}
      <Card>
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
      <Card>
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

      {/* Credit Utilization Gauge per Card */}
      <Card>
        <CardHeader>
          <CardTitle>Credit Utilization per Card</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {creditCards.length === 0 ? (
            <div className="h-56">
              <EmptyChart message="Add a credit card to monitor utilization" />
            </div>
          ) : (
            creditCards.map((card) => {
              const pct =
                card.credit_limit > 0
                  ? Math.min(100, (card.used_amount / card.credit_limit) * 100)
                  : 0;
              const barColor =
                pct >= 70
                  ? "bg-rose-500"
                  : pct >= 30
                    ? "bg-amber-500"
                    : "bg-emerald-500";
              return (
                <div key={card.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 font-medium">
                      <BankLogo
                        logoKey={card.logo_key}
                        hint={`${card.issuer} ${card.card_name}`}
                        kind="card"
                        size="xs"
                      />
                      <span className="truncate">
                        {card.card_name}
                        {card.last4 && (
                          <span className="text-muted-foreground">
                            {" "}
                            (••{card.last4})
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {formatCurrency(card.used_amount)} /{" "}
                      {formatCurrency(card.credit_limit)} ({pct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Fee vs Cashback Comparison */}
      <Card>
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
