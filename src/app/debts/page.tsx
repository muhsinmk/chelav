import { AppShell } from "@/components/app-shell";
import { DebtsView } from "@/components/debts-view";
import { requirePageAuth } from "@/lib/auth";
import { getFinanceSnapshot } from "@/lib/sheets";

export const dynamic = "force-dynamic";

export default async function DebtsPage() {
  await requirePageAuth();
  const snapshot = await getFinanceSnapshot();

  return (
    <AppShell
      creditCards={snapshot.creditCards}
      debitAccounts={snapshot.debitAccounts}
    >
      <DebtsView
        debts={snapshot.debts}
        debitAccounts={snapshot.debitAccounts}
      />
    </AppShell>
  );
}
