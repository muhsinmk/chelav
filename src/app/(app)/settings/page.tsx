import { SettingsView } from "@/components/settings-view";
import { requirePageAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requirePageAuth();

  return <SettingsView />;
}
