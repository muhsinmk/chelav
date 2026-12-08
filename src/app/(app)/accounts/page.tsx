import { AccountsView } from "@/components/accounts-view";
import { requirePageAuth } from "@/lib/auth";
import { getCardsAndAccountsData } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  await requirePageAuth();
  const data = await getCardsAndAccountsData();

  return <AccountsView accounts={data.debitAccounts} />;
}
