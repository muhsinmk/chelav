import { AppShell } from "@/components/app-shell";
import { ReportsView } from "@/components/reports-view";
import { requirePageAuth } from "@/lib/auth";
import { getFinanceSnapshot } from "@/lib/sheets";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  await requirePageAuth();
  const snapshot = await getFinanceSnapshot();

  return (
    <AppShell
      creditCards={snapshot.creditCards}
      debitAccounts={snapshot.debitAccounts}
    >
      <ReportsView snapshot={snapshot} />
    </AppShell>
  );
}
