"use client";

import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Lock, ShieldCheck, Smartphone } from "lucide-react";
import { InstallAppButton, PwaRegistrar } from "@/components/pwa-register";
import { Button, Card, CardContent } from "@/components/ui/primitives";

function LoginContent() {
  const params = useSearchParams();
  const error = params.get("error");

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
      <PwaRegistrar />
      <div className="pointer-events-none absolute -top-32 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-indigo-500/15 blur-3xl" />
      <Card className="relative w-full max-w-md border-border/80 shadow-xl">
        <CardContent className="space-y-6 p-6 sm:p-8">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-700 text-sm font-bold text-white shadow-md shadow-indigo-500/30">
              FL
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">FinLedger</h1>
              <p className="text-xs text-muted-foreground">
                Private Personal Finance OS
              </p>
            </div>
          </div>

          <div className="space-y-2.5 rounded-2xl border border-border bg-muted/40 p-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              Zero-Database Architecture
            </div>
            <p className="leading-relaxed">
              All ledger data is stored exclusively in your private Google Sheet
              and accessed server-side. Sign-in is restricted to your
              whitelisted Google account.
            </p>
            <div className="flex items-center gap-2 pt-1 text-[11px] font-medium text-indigo-500">
              <Smartphone className="h-3.5 w-3.5" />
              Installable as a mobile &amp; desktop PWA
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-500">
              {error === "AccessDenied"
                ? "Access denied. This Google account is not on the ALLOWED_USER_EMAIL whitelist."
                : "Authentication failed. Please check your Google OAuth configuration."}
            </div>
          )}

          <div className="space-y-2.5">
            <Button
              className="h-11 w-full text-sm"
              onClick={() => signIn("google", { callbackUrl: "/" })}
            >
              <Lock className="h-4 w-4" />
              Continue with Google
            </Button>
            <InstallAppButton />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginContent />
    </Suspense>
  );
}
