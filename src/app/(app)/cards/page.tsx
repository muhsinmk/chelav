import { CardsView } from "@/components/cards-view";
import { requirePageAuth } from "@/lib/auth";
import { getCardsAndAccountsData } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function CardsPage() {
  await requirePageAuth();
  const data = await getCardsAndAccountsData();

  return (
    <CardsView
      creditCards={data.creditCards}
      debitAccounts={data.debitAccounts}
    />
  );
}
