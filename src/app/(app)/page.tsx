import { HomeDashboard } from "@/components/home/home-dashboard";
import { requirePageAuth } from "@/lib/auth";
import { getFinanceSnapshot } from "@/lib/data";
import { todayISO } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  await requirePageAuth();
  const snapshot = await getFinanceSnapshot();
  const todayYmd = todayISO();

  return <HomeDashboard snapshot={snapshot} todayYmd={todayYmd} />;
}
