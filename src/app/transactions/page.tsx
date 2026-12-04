import { AppShell } from "@/components/app-shell";
import { TransactionsView } from "@/components/transactions-view";
import { requirePageAuth } from "@/lib/auth";
import { getFinanceSnapshot } from "@/lib/sheets";

export const dynamic = "force-dynamic";

export default async function TransactionsPage() {
  await requirePageAuth();
  const snapshot = await getFinanceSnapshot();

  return (
    <AppShell
      creditCards={snapshot.creditCards}
      debitAccounts={snapshot.debitAccounts}
    >
      <TransactionsView
        transactions={snapshot.transactions}
        creditCards={snapshot.creditCards}
        debitAccounts={snapshot.debitAccounts}
      />
    </AppShell>
  );
}
