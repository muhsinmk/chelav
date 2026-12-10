import { PaymentHistoryView } from "@/components/payment-history-view";
import { requirePageAuth } from "@/lib/auth";
import { getTransactionsPageData } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function PaymentHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    type?: string;
    category?: string;
    month?: string;
    account?: string;
  }>;
}) {
  await requirePageAuth();
  const [data, resolvedParams] = await Promise.all([
    getTransactionsPageData(),
    searchParams,
  ]);

  return (
    <PaymentHistoryView
      transactions={data.transactions}
      creditCards={data.creditCards}
      debitAccounts={data.debitAccounts}
      initialQuery={resolvedParams.q ?? ""}
      initialType={resolvedParams.type ?? "ALL"}
      initialCategory={resolvedParams.category ?? "ALL"}
      initialMonth={resolvedParams.month ?? "ALL"}
      initialAccount={resolvedParams.account ?? "ALL"}
    />
  );
}
