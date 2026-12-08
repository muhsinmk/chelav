import { AppShell } from "@/components/app-shell";
import { SubscriptionsView } from "@/components/subscriptions-view";
import { requirePageAuth } from "@/lib/auth";
import { getSubscriptionsPageData } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function SubscriptionsPage() {
  await requirePageAuth();
  const data = await getSubscriptionsPageData();

  return (
    <AppShell creditCards={data.creditCards} debitAccounts={data.debitAccounts}>
      <SubscriptionsView
        subscriptions={data.subscriptions}
        creditCards={data.creditCards}
        debitAccounts={data.debitAccounts}
      />
    </AppShell>
  );
}
