import { DebtsView } from "@/components/debts-view";
import { requirePageAuth } from "@/lib/auth";
import { getDebtsPageData } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function DebtsPage() {
  await requirePageAuth();
  const data = await getDebtsPageData();

  return <DebtsView debts={data.debts} debitAccounts={data.debitAccounts} />;
}
