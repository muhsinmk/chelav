import { LoansView } from "@/components/loans-view";
import { requirePageAuth } from "@/lib/auth";
import { getLoansPageData } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function LoansPage() {
  await requirePageAuth();
  const data = await getLoansPageData();

  return (
    <LoansView
      loans={data.loans}
      creditCards={data.creditCards}
      debitAccounts={data.debitAccounts}
    />
  );
}
