"use client";

import { useSyncExternalStore } from "react";
import { signOut, useSession } from "next-auth/react";
import { useTheme } from "next-themes";
import {
  Compass,
  Lock,
  LogOut,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { SecuritySettingsPanel, useBiometricSecurity } from "./biometric-lock";
import { InstallAppButton } from "./pwa-register";
import { PermissionsSettingsCard } from "./pwa-permissions";
import { useShell } from "./shell-context";
import { Badge, Button, Card, CardContent } from "./ui/primitives";

const emptySubscribe = () => () => {};

export function SettingsView() {
  const { data: session } = useSession();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isDark = mounted && resolvedTheme === "dark";

  const {
    enabled: lockEnabled,
    biometricEnabled,
    passwordEnabled,
    userEmail,
    lockNow,
  } = useBiometricSecurity();
  const { openTour } = useShell();

  const displayName = session?.user?.name || "Owner";
  const displayEmail = session?.user?.email || userEmail || "";

  const lockBadgeText = lockEnabled
    ? biometricEnabled && passwordEnabled
      ? "Password + Biometric"
      : biometricEnabled
        ? "Biometric Active"
        : "Password Lock Active"
    : "Lock Off";

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-400">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
                Settings
              </h1>
              <Badge tone={lockEnabled ? "success" : "neutral"}>
                <ShieldCheck className="mr-1 h-3 w-3" />
                {lockBadgeText}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground sm:text-sm">
              Set an application password, configure fingerprint unlock,
              appearance, and data controls.
            </p>
          </div>
        </div>

        {lockEnabled && (
          <Button type="button" variant="outline" size="sm" onClick={lockNow}>
            <Lock className="h-3.5 w-3.5" />
            <span>Lock App Now</span>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        {/* Security, App Password, Fingerprint, Auto-Lock & Danger Zone */}
        <section aria-label="Security and app lock">
          <SecuritySettingsPanel />
        </section>

        {/* Account & Appearance Sidebar */}
        <aside className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-4 sm:p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Account
                </p>
                <p className="mt-1.5 truncate text-sm font-semibold text-foreground">
                  {displayName}
                </p>
                {displayEmail && (
                  <p className="truncate text-xs text-muted-foreground">
                    {displayEmail}
                  </p>
                )}
              </div>

              <div className="border-t border-border/70 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Appearance &amp; App
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setTheme(isDark ? "light" : "dark")}
                    aria-label="Toggle color theme"
                  >
                    {isDark ? (
                      <Sun className="h-3.5 w-3.5" />
                    ) : (
                      <Moon className="h-3.5 w-3.5" />
                    )}
                    <span>{isDark ? "Switch to Light" : "Switch to Dark"}</span>
                  </Button>
                  <InstallAppButton />
                </div>
              </div>

              <div className="border-t border-border/70 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Help &amp; Walkthrough
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Need a quick refresher? Replay the guided app tour anytime.
                </p>
                <div className="mt-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={openTour}
                  >
                    <Compass className="h-3.5 w-3.5 text-brand-400" />
                    <span>Replay App Tour</span>
                  </Button>
                </div>
              </div>

              <div className="border-t border-border/70 pt-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start text-muted-foreground hover:text-destructive"
                  onClick={() => signOut({ callbackUrl: "/login" })}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </Button>
              </div>
            </CardContent>
          </Card>

          <PermissionsSettingsCard />
        </aside>
      </div>
    </div>
  );
}
