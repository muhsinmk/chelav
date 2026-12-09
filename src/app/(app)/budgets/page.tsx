import { BudgetsView } from "@/components/budgets-view";
import { requirePageAuth } from "@/lib/auth";
import { getBudgetsPageData } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function BudgetsPage() {
  await requirePageAuth();
  const data = await getBudgetsPageData();

  return (
    <BudgetsView budgets={data.budgets} transactions={data.transactions} />
  );
}
