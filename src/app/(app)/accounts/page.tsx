import { AccountsView } from "@/components/accounts-view";
import { requirePageAuth } from "@/lib/auth";
import { getTransactionsPageData } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  await requirePageAuth();
  const data = await getTransactionsPageData();

  return (
    <AccountsView
      accounts={data.debitAccounts}
      transactions={data.transactions}
    />
  );
}
