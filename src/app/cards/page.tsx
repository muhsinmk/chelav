import { AppShell } from "@/components/app-shell";
import { CardsView } from "@/components/cards-view";
import { requirePageAuth } from "@/lib/auth";
import { getFinanceSnapshot } from "@/lib/sheets";

export const dynamic = "force-dynamic";

export default async function CardsPage() {
  await requirePageAuth();
  const snapshot = await getFinanceSnapshot();

  return (
    <AppShell
      creditCards={snapshot.creditCards}
      debitAccounts={snapshot.debitAccounts}
    >
      <CardsView
        creditCards={snapshot.creditCards}
        debitAccounts={snapshot.debitAccounts}
      />
    </AppShell>
  );
}
