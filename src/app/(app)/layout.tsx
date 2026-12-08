import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { requirePageAuth } from "@/lib/auth";
import { getAppShellData } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requirePageAuth();
  const data = await getAppShellData();

  return (
    <AppShell
      creditCards={data.creditCards}
      debitAccounts={data.debitAccounts}
      categories={data.categories}
    >
      {children}
    </AppShell>
  );
}
