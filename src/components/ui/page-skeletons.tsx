import { Card, CardContent, CardHeader, Skeleton } from "./primitives";

function HeroSkeleton({
  actionCount = 4,
  statCount = 2,
}: {
  actionCount?: number;
  statCount?: number;
}) {
  return (
    <section className="flex flex-col items-center pt-3 text-center">
      <Skeleton className="h-4 w-28 rounded-full" />
      <Skeleton className="mt-2.5 h-10 w-52 rounded-2xl sm:h-12 sm:w-64" />
      <Skeleton className="mt-2 h-3.5 w-36 rounded-full" />
      {statCount > 0 && (
        <div className="mt-4 flex flex-wrap justify-center gap-2.5">
          {Array.from({ length: statCount }).map((_, idx) => (
            <Skeleton key={idx} className="h-8 w-32 rounded-full" />
          ))}
        </div>
      )}
      {actionCount > 0 && (
        <div className="mt-5 flex flex-wrap justify-center gap-4 sm:gap-5">
          {Array.from({ length: actionCount }).map((_, idx) => (
            <div key={idx} className="flex flex-col items-center gap-1.5">
              <Skeleton className="h-12 w-12 rounded-full" />
              <Skeleton className="h-3 w-12 rounded-full" />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Skeleton for the Home / Overview route. */
export function OverviewSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading overview"
      className="mx-auto grid w-full max-w-none grid-cols-1 gap-[22px] lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)] lg:items-start"
    >
      <div className="min-w-0 space-y-[22px]">
        <HeroSkeleton statCount={0} actionCount={4} />
        <Skeleton className="h-[84px] w-full rounded-[22px]" />
        <Card className="rounded-[22px] p-4 space-y-3">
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
      </div>

      <div className="hidden space-y-4 lg:block">
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx} className="p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-4 w-4 rounded-full" />
              </div>
              <Skeleton className="h-6 w-28" />
              <Skeleton className="h-3 w-36" />
            </Card>
          ))}
        </div>
        <Card className="rounded-[24px] p-[18px] space-y-3">
          <Skeleton className="h-5 w-28" />
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between py-2">
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </Card>
        <Card className="rounded-[24px] p-5">
          <Skeleton className="h-56 w-full rounded-2xl" />
        </Card>
      </div>
    </div>
  );
}

/** Inline skeleton shown when switching filters on TransactionsView. */
export function TransactionsResultsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Updating transactions"
      className="space-y-4"
    >
      <Card className="rounded-[22px] px-4 py-3 md:hidden space-y-3">
        <Skeleton className="h-4 w-28" />
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-3 py-1.5">
            <Skeleton className="h-9 w-9 shrink-0 rounded-[11px]" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-36" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-4 w-20" />
          </div>
        ))}
      </Card>

      <Card className="hidden md:block">
        <CardContent className="p-0 divide-y divide-border">
          <div className="flex items-center justify-between bg-muted/30 px-4 py-3">
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={idx} className="h-3.5 w-20" />
            ))}
          </div>
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-4 px-4 py-3.5"
            >
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

/** Skeleton for the Transactions route. */
export function TransactionsPageSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading transactions"
      className="space-y-4"
    >
      <HeroSkeleton />
      <div className="flex flex-wrap items-center gap-2.5">
        <Skeleton className="h-10 w-full sm:w-64 rounded-xl" />
        <Skeleton className="h-10 w-full sm:flex-1 sm:min-w-[180px] sm:max-w-xs rounded-xl" />
        <Skeleton className="h-10 flex-1 min-w-[130px] sm:flex-none sm:w-36 rounded-xl" />
        <Skeleton className="h-10 flex-1 min-w-[140px] sm:flex-none sm:w-44 rounded-xl" />
      </div>
      <TransactionsResultsSkeleton />
    </div>
  );
}

/** Generic card-grid page skeleton used for Cards, Accounts, Loans, Subscriptions. */
function CardGridPageSkeleton({
  colsClass,
  count,
  aspectCard = false,
}: {
  colsClass: string;
  count: number;
  aspectCard?: boolean;
}) {
  return (
    <div aria-busy="true" aria-label="Loading section" className="space-y-6">
      <HeroSkeleton />
      <div className={`grid gap-4 ${colsClass}`}>
        {Array.from({ length: count }).map((_, idx) =>
          aspectCard ? (
            <Skeleton
              key={idx}
              className="aspect-[1.6/1] w-full rounded-[24px]"
            />
          ) : (
            <Card key={idx} className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 rounded-2xl" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </div>
                <Skeleton className="h-5 w-14 rounded-full" />
              </div>
              <Skeleton className="h-7 w-32" />
              <Skeleton className="h-2 w-full rounded-full" />
              <div className="flex justify-between">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-20" />
              </div>
            </Card>
          )
        )}
      </div>
    </div>
  );
}

export function CardsPageSkeleton() {
  return (
    <CardGridPageSkeleton
      colsClass="grid-cols-1 md:grid-cols-2"
      count={4}
      aspectCard
    />
  );
}

export function AccountsPageSkeleton() {
  return (
    <CardGridPageSkeleton
      colsClass="grid-cols-1 md:grid-cols-2 xl:grid-cols-3"
      count={3}
    />
  );
}

export function LoansPageSkeleton() {
  return (
    <CardGridPageSkeleton
      colsClass="grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
      count={3}
    />
  );
}

export function SubscriptionsPageSkeleton() {
  return (
    <CardGridPageSkeleton
      colsClass="grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
      count={3}
    />
  );
}

export function DebtsPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading debts" className="space-y-6">
      <HeroSkeleton />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {Array.from({ length: 2 }).map((_, idx) => (
          <Card key={idx} className="p-4 space-y-2">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-7 w-28" />
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Card key={idx} className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-3 w-40" />
          </Card>
        ))}
      </div>
    </div>
  );
}

export function RewardsPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading rewards" className="space-y-6">
      <HeroSkeleton />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Card key={idx} className="p-4 space-y-2">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-7 w-28" />
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Card key={idx} className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-3 w-32" />
          </Card>
        ))}
      </div>
    </div>
  );
}

/** Inline skeleton shown below period/category controls when switching options in ReportsView. */
export function ReportsContentSkeleton() {
  return (
    <div aria-busy="true" aria-label="Updating report" className="space-y-6">
      <HeroSkeleton />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {Array.from({ length: 2 }).map((_, idx) => (
          <Card key={idx}>
            <CardHeader className="pb-1">
              <Skeleton className="h-3.5 w-40" />
            </CardHeader>
            <CardContent className="space-y-2">
              <Skeleton className="h-8 w-32" />
              <Skeleton className="h-3 w-28" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="p-5 space-y-4">
        <Skeleton className="h-5 w-48" />
        {Array.from({ length: 5 }).map((_, row) => (
          <div key={row} className="space-y-1.5">
            <div className="flex justify-between">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-3.5 w-24" />
            </div>
            <Skeleton className="h-2 w-full rounded-full" />
          </div>
        ))}
      </Card>
    </div>
  );
}

export function ReportsPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading reports" className="space-y-6">
      <div className="flex flex-col items-center gap-3">
        <Skeleton className="h-10 w-80 max-w-full rounded-full" />
        <Skeleton className="h-10 w-full max-w-md rounded-xl" />
      </div>
      <ReportsContentSkeleton />
    </div>
  );
}

export function CategoriesGridSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading categories"
      className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: 9 }).map((_, idx) => (
        <Card key={idx} className="flex items-center justify-between p-4">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-16 rounded-full" />
          </div>
          <div className="flex gap-1.5">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-8 w-8 rounded-lg" />
          </div>
        </Card>
      ))}
    </div>
  );
}

export function CategoriesPageSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading category master"
      className="space-y-6"
    >
      <div className="flex flex-col items-center gap-3">
        <Skeleton className="h-10 w-64 rounded-full" />
      </div>
      <Card className="p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Skeleton className="h-10 flex-1 rounded-xl" />
          <Skeleton className="h-10 w-36 rounded-xl" />
        </div>
      </Card>
      <CategoriesGridSkeleton />
    </div>
  );
}

export function BudgetsListSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading budgets"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: 6 }).map((_, idx) => (
        <Card key={idx} className="space-y-2.5 p-4">
          {/* Header Row: Category Icon + Title/Pacing + Badge & Actions */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <Skeleton className="h-9 w-9 shrink-0 rounded-xl" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-36" />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Skeleton className="h-5 w-12 rounded-full" />
              <Skeleton className="h-7 w-7 rounded-full" />
              <Skeleton className="h-7 w-7 rounded-full" />
            </div>
          </div>

          {/* Remaining vs Spent / Limit */}
          <div className="flex items-baseline justify-between gap-2">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-3.5 w-28" />
          </div>

          {/* Progress Bar + Compact Footer */}
          <div className="space-y-1.5">
            <Skeleton className="h-2 w-full rounded-full" />
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-14" />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

export function BudgetsPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading budgets" className="space-y-6">
      <section className="w-full max-w-none space-y-4 lg:glass lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-center lg:gap-6 lg:space-y-0 lg:rounded-[26px] lg:p-6">
        <div className="min-w-0 space-y-3 text-center lg:text-left">
          <div className="space-y-2">
            <Skeleton className="mx-auto h-3.5 w-44 rounded-full lg:mx-0" />
            <Skeleton className="mx-auto h-7 w-48 rounded-xl lg:mx-0" />
            <Skeleton className="mx-auto h-3 w-64 max-w-full rounded-full lg:mx-0" />
          </div>
          <div className="flex flex-wrap justify-center gap-2 lg:justify-start">
            <Skeleton className="h-7 w-24 rounded-full" />
            <Skeleton className="h-7 w-24 rounded-full" />
            <Skeleton className="h-7 w-28 rounded-full" />
          </div>
        </div>

        <div className="glass-wine grid grid-cols-4 rounded-[22px] px-1.5 pb-3 pt-3.5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="flex flex-col items-center gap-2">
              <Skeleton className="h-11 w-11 rounded-full sm:h-[51px] sm:w-[51px]" />
              <Skeleton className="h-3 w-12 rounded-full" />
            </div>
          ))}
        </div>
      </section>

      <div className="flex justify-center">
        <Skeleton className="h-10 w-80 max-w-full rounded-full" />
      </div>
      <BudgetsListSkeleton />
    </div>
  );
}

export function SettingsSectionSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Updating settings section"
      className="space-y-4"
    >
      <div className="glass rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-6 w-11 rounded-full" />
        </div>
        <Skeleton className="h-3.5 w-64 max-w-full" />
      </div>
      <div className="glass rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-6 w-11 rounded-full" />
        </div>
        <Skeleton className="h-3.5 w-72 max-w-full" />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      </div>
      <div className="glass rounded-2xl p-4 space-y-2.5">
        <Skeleton className="h-3.5 w-32" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Skeleton className="h-8 w-full rounded-full" />
          <Skeleton className="h-8 w-full rounded-full" />
          <Skeleton className="h-8 w-full rounded-full" />
          <Skeleton className="h-8 w-full rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function SettingsPageSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <Skeleton className="h-11 w-11 rounded-2xl" />
          <div className="space-y-2">
            <Skeleton className="h-6 w-36" />
            <Skeleton className="h-3.5 w-72 max-w-full" />
          </div>
        </div>
        <Skeleton className="h-8 w-28 rounded-full" />
      </div>

      {/* Mobile pill bar skeleton */}
      <div className="flex gap-2 overflow-hidden lg:hidden">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Skeleton key={idx} className="h-9 w-28 shrink-0 rounded-full" />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Desktop sub-menu rail skeleton */}
        <div className="hidden glass rounded-[24px] p-2.5 space-y-1.5 lg:block">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center gap-3 rounded-2xl px-3 py-2.5"
            >
              <Skeleton className="h-8 w-8 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-2.5 w-32" />
              </div>
            </div>
          ))}
        </div>

        <SettingsSectionSkeleton />
      </div>
    </div>
  );
}

export function PaymentHistoryPageSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Skeleton className="h-9 w-24 rounded-full" />
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3 w-48" />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Skeleton className="h-10 w-full rounded-xl sm:max-w-xs sm:flex-1" />
        <Skeleton className="h-10 flex-1 rounded-xl sm:w-36 sm:flex-none" />
        <Skeleton className="h-10 flex-1 rounded-xl sm:w-44 sm:flex-none" />
        <Skeleton className="h-10 flex-1 rounded-xl sm:w-44 sm:flex-none" />
      </div>
      <TransactionsResultsSkeleton />
    </div>
  );
}

export function getRouteSkeleton(href: string) {
  switch (href) {
    case "/transactions":
      return <TransactionsPageSkeleton />;
    case "/transactions/history":
      return <PaymentHistoryPageSkeleton />;
    case "/cards":
      return <CardsPageSkeleton />;
    case "/accounts":
      return <AccountsPageSkeleton />;
    case "/loans":
      return <LoansPageSkeleton />;
    case "/debts":
      return <DebtsPageSkeleton />;
    case "/subscriptions":
      return <SubscriptionsPageSkeleton />;
    case "/rewards":
      return <RewardsPageSkeleton />;
    case "/reports":
      return <ReportsPageSkeleton />;
    case "/budgets":
      return <BudgetsPageSkeleton />;
    case "/categories":
      return <CategoriesPageSkeleton />;
    case "/settings":
      return <SettingsPageSkeleton />;
    case "/":
    default:
      return <OverviewSkeleton />;
  }
}
