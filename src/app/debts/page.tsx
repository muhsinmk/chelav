import { AppShell } from "@/components/app-shell";
import { DebtsView } from "@/components/debts-view";
import { requirePageAuth } from "@/lib/auth";
import { getDebtsPageData } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function DebtsPage() {
  await requirePageAuth();
  const data = await getDebtsPageData();

  return (
    <AppShell creditCards={data.creditCards} debitAccounts={data.debitAccounts}>
      <DebtsView debts={data.debts} debitAccounts={data.debitAccounts} />
    </AppShell>
  );
}
