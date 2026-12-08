import { RewardsView } from "@/components/rewards-view";
import { requirePageAuth } from "@/lib/auth";
import { getRewardsPageData } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function RewardsPage() {
  await requirePageAuth();
  const data = await getRewardsPageData();

  return (
    <RewardsView
      rewards={data.rewards}
      creditCards={data.creditCards}
      transactions={data.transactions}
    />
  );
}
