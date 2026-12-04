import { AppShell } from "@/components/app-shell";
import { AccountsView } from "@/components/accounts-view";
import { requirePageAuth } from "@/lib/auth";
import { getFinanceSnapshot } from "@/lib/sheets";

export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  await requirePageAuth();
  const snapshot = await getFinanceSnapshot();

  return (
    <AppShell
      creditCards={snapshot.creditCards}
      debitAccounts={snapshot.debitAccounts}
    >
      <AccountsView accounts={snapshot.debitAccounts} />
    </AppShell>
  );
}
