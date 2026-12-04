import { AppShell } from "@/components/app-shell";
import { RewardsView } from "@/components/rewards-view";
import { requirePageAuth } from "@/lib/auth";
import { getFinanceSnapshot } from "@/lib/sheets";

export const dynamic = "force-dynamic";

export default async function RewardsPage() {
  await requirePageAuth();
  const snapshot = await getFinanceSnapshot();

  return (
    <AppShell
      creditCards={snapshot.creditCards}
      debitAccounts={snapshot.debitAccounts}
    >
      <RewardsView
        rewards={snapshot.rewards}
        creditCards={snapshot.creditCards}
        transactions={snapshot.transactions}
      />
    </AppShell>
  );
}
