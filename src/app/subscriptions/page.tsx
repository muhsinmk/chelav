import { AppShell } from "@/components/app-shell";
import { SubscriptionsView } from "@/components/subscriptions-view";
import { requirePageAuth } from "@/lib/auth";
import { getFinanceSnapshot } from "@/lib/sheets";

export const dynamic = "force-dynamic";

export default async function SubscriptionsPage() {
  await requirePageAuth();
  const snapshot = await getFinanceSnapshot();

  return (
    <AppShell
      creditCards={snapshot.creditCards}
      debitAccounts={snapshot.debitAccounts}
    >
      <SubscriptionsView
        subscriptions={snapshot.subscriptions}
        creditCards={snapshot.creditCards}
        debitAccounts={snapshot.debitAccounts}
      />
    </AppShell>
  );
}
