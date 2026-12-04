import { AppShell } from "@/components/app-shell";
import { LoansView } from "@/components/loans-view";
import { requirePageAuth } from "@/lib/auth";
import { getFinanceSnapshot } from "@/lib/sheets";

export const dynamic = "force-dynamic";

export default async function LoansPage() {
  await requirePageAuth();
  const snapshot = await getFinanceSnapshot();

  return (
    <AppShell
      creditCards={snapshot.creditCards}
      debitAccounts={snapshot.debitAccounts}
    >
      <LoansView
        loans={snapshot.loans}
        creditCards={snapshot.creditCards}
        debitAccounts={snapshot.debitAccounts}
      />
    </AppShell>
  );
}
