import { TransactionsView } from "@/components/transactions-view";
import { requirePageAuth } from "@/lib/auth";
import { getTransactionsPageData } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function TransactionsPage() {
  await requirePageAuth();
  const data = await getTransactionsPageData();

  return (
    <TransactionsView
      transactions={data.transactions}
      creditCards={data.creditCards}
      debitAccounts={data.debitAccounts}
    />
  );
}
