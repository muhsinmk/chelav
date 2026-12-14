"use client";

import { useSyncExternalStore } from "react";
import { signOut, useSession } from "next-auth/react";
import { useTheme } from "next-themes";
import {
  Bell,
  CalendarRange,
  Clock3,
  Compass,
  Database,
  Lock,
  LogOut,
  type LucideIcon,
  Moon,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  UserCircle2,
} from "lucide-react";
import type { HomePeriod } from "@/lib/finance-logic";
import { cn } from "@/lib/utils";
import { SecuritySettingsPanel, useBiometricSecurity } from "./biometric-lock";
import { useOfflineSync } from "./offline-sync";
import { useHomePeriod } from "./home/home-period-store";
import {
  PermissionsSettingsCard,
  useNotificationPermission,
} from "./pwa-permissions";
import { InstallAppButton } from "./pwa-register";
import { useTimeFormat } from "./ui/time-format-store";
import { useShell } from "./shell-context";
import { SettingsSectionSkeleton } from "./ui/page-skeletons";
import { Badge, Button, Card, CardContent } from "./ui/primitives";
import { useOptionSwitchSkeleton } from "./ui/use-option-skeleton";

const emptySubscribe = () => () => {};

type SettingsSubMenuId = "security" | "preferences" | "permissions" | "account";

const TAB_HASH_EVENT = "chelav:settings-tab-change";
const VALID_TABS = new Set<SettingsSubMenuId>([
  "security",
  "preferences",
  "permissions",
  "account",
]);

function readSettingsTabSnapshot(): SettingsSubMenuId {
  if (typeof window === "undefined") return "security";
  const raw = window.location.hash.replace(/^#/, "").toLowerCase();
  return VALID_TABS.has(raw as SettingsSubMenuId)
    ? (raw as SettingsSubMenuId)
    : "security";
}

function subscribeSettingsTab(cb: () => void) {
  window.addEventListener("hashchange", cb);
  window.addEventListener(TAB_HASH_EVENT, cb);
  return () => {
    window.removeEventListener("hashchange", cb);
    window.removeEventListener(TAB_HASH_EVENT, cb);
  };
}

function writeSettingsTab(next: SettingsSubMenuId) {
  if (typeof window === "undefined") return;
  window.history.replaceState(null, "", `#${next}`);
  window.dispatchEvent(new Event(TAB_HASH_EVENT));
}

const SUB_MENUS: {
  id: SettingsSubMenuId;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: LucideIcon;
}[] = [
  {
    id: "security",
    label: "Security & Lock",
    shortLabel: "Security",
    subtitle: "Biometrics, PIN & timeout",
    icon: ShieldCheck,
  },
  {
    id: "preferences",
    label: "Preferences",
    shortLabel: "Preferences",
    subtitle: "Theme, time format & Home period",
    icon: SlidersHorizontal,
  },
  {
    id: "permissions",
    label: "Permissions & PWA",
    shortLabel: "Permissions",
    subtitle: "Alerts & offline storage",
    icon: Bell,
  },
  {
    id: "account",
    label: "Account & Data",
    shortLabel: "Account",
    subtitle: "Profile, reset data & sign out",
    icon: Database,
  },
];

export function SettingsView() {
  const { data: session } = useSession();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isDark = mounted && resolvedTheme === "dark";

  const activeTab = useSyncExternalStore(
    subscribeSettingsTab,
    readSettingsTabSnapshot,
    () => "security" as const
  );
  const { isSwitching, triggerSwitch } = useOptionSwitchSkeleton(140);

  const {
    enabled: lockEnabled,
    biometricEnabled,
    passwordEnabled,
    userEmail,
    lockNow,
  } = useBiometricSecurity();
  const { clearUserOutbox } = useOfflineSync();
  const [homePeriod, setHomePeriod] = useHomePeriod();
  const [timeFormat, setTimeFormat] = useTimeFormat();
  const notifPerm = useNotificationPermission();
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

  const handleSelectTab = (next: SettingsSubMenuId) => {
    if (next === activeTab) return;
    triggerSwitch(() => writeSettingsTab(next));
  };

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
              Organized controls for app security, display preferences,
              permissions, and account data.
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

      {/* Mobile horizontal sub-menu pills */}
      <nav
        aria-label="Settings sub-menus"
        className="app-scroll -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:hidden"
      >
        {SUB_MENUS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const warnDot =
            item.id === "permissions" &&
            (notifPerm === "default" || notifPerm === "denied");
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => handleSelectTab(item.id)}
              className={cn(
                "relative inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all",
                active
                  ? "btn-red border-transparent"
                  : "border-border bg-secondary/40 text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.shortLabel}</span>
              {warnDot && (
                <span
                  aria-label="Action optional"
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    active ? "bg-white" : "bg-amber-400"
                  )}
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Desktop sub-menu sidebar + Active sub-menu content */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[248px_minmax(0,1fr)] lg:items-start">
        <aside className="hidden lg:block">
          <nav
            aria-label="Settings sub-menus"
            className="glass sticky top-20 space-y-1 rounded-[24px] p-2.5"
          >
            {SUB_MENUS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const warnDot =
                item.id === "permissions" &&
                (notifPerm === "default" || notifPerm === "denied");
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => handleSelectTab(item.id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-all",
                    active
                      ? "bg-brand-500/15 text-foreground ring-1 ring-brand-500/35"
                      : "text-muted-foreground hover:bg-accent/70 hover:text-foreground"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors",
                      active
                        ? "bg-brand-500 text-white"
                        : "bg-secondary text-muted-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-xs font-semibold">
                      <span className="truncate">{item.label}</span>
                      {warnDot && (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                      )}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {item.subtitle}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        <section
          aria-live="polite"
          aria-label={
            SUB_MENUS.find((m) => m.id === activeTab)?.label ?? "Settings panel"
          }
          className="min-w-0"
        >
          {isSwitching ? (
            <SettingsSectionSkeleton />
          ) : activeTab === "security" ? (
            <SecuritySettingsPanel section="lock" />
          ) : activeTab === "preferences" ? (
            <div className="space-y-4">
              {/* Theme & App Install */}
              <Card>
                <CardContent className="space-y-4 p-4 sm:p-5">
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">
                      Appearance &amp; App
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Switch light or dark theme and install Chelav on your home
                      screen.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setTheme(isDark ? "light" : "dark")}
                      aria-label="Toggle color theme"
                    >
                      {isDark ? (
                        <Sun className="h-3.5 w-3.5 text-amber-400" />
                      ) : (
                        <Moon className="h-3.5 w-3.5 text-brand-400" />
                      )}
                      <span>
                        {isDark
                          ? "Switch to Light Mode"
                          : "Switch to Dark Mode"}
                      </span>
                    </Button>
                    <InstallAppButton />
                  </div>
                </CardContent>
              </Card>

              {/* Default Home Overview Period */}
              <Card>
                <CardContent className="space-y-3 p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                        <CalendarRange className="h-4 w-4 text-brand-400" />
                        <span>Home Screen Period</span>
                      </h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Choose what time range the Home cash flow, recent
                        transactions, and charts display by default.
                      </p>
                    </div>
                    <Badge tone="neutral">{homePeriod}</Badge>
                  </div>
                  <div
                    role="group"
                    aria-label="Default Home overview period"
                    className="inline-flex rounded-full border border-border bg-secondary/50 p-1"
                  >
                    {(
                      [
                        { value: "WEEK", label: "Week" },
                        { value: "MONTH", label: "Month" },
                        { value: "YEAR", label: "Year" },
                      ] as { value: HomePeriod; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={homePeriod === opt.value}
                        onClick={() => setHomePeriod(opt.value)}
                        className={cn(
                          "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all",
                          homePeriod === opt.value
                            ? "btn-red"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Time Format */}
              <Card>
                <CardContent className="space-y-3 p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                        <Clock3 className="h-4 w-4 text-brand-400" />
                        <span>Time Format</span>
                      </h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Choose how payment times appear across the app.
                      </p>
                    </div>
                    <Badge tone="neutral">
                      {timeFormat === "12H" ? "12-hour" : "24-hour"}
                    </Badge>
                  </div>
                  <div
                    role="group"
                    aria-label="Payment time format"
                    className="inline-flex rounded-full border border-border bg-secondary/50 p-1"
                  >
                    {(
                      [
                        { value: "12H", label: "12-hour (AM/PM)" },
                        { value: "24H", label: "24-hour" },
                      ] as const
                    ).map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={timeFormat === option.value}
                        onClick={() => setTimeFormat(option.value)}
                        className={cn(
                          "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all",
                          timeFormat === option.value
                            ? "btn-red"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Guided App Tour */}
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">
                      Help &amp; Walkthrough
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Need a quick refresher on adding transactions, cards, or
                      budgets? Replay the interactive tour anytime.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={openTour}
                  >
                    <Compass className="h-3.5 w-3.5 text-brand-400" />
                    <span>Replay App Tour</span>
                  </Button>
                </CardContent>
              </Card>
            </div>
          ) : activeTab === "permissions" ? (
            <PermissionsSettingsCard />
          ) : (
            <div className="space-y-4">
              {/* Signed-In Account */}
              <Card>
                <CardContent className="space-y-4 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-400">
                        <UserCircle2 className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate text-sm font-semibold text-foreground">
                          {displayName}
                        </h2>
                        {displayEmail && (
                          <p className="truncate text-xs text-muted-foreground">
                            {displayEmail}
                          </p>
                        )}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-muted-foreground hover:border-destructive/40 hover:text-destructive"
                      onClick={() => {
                        void clearUserOutbox();
                        void signOut({ callbackUrl: "/login" });
                      }}
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </Button>
                  </div>
                  <p className="border-t border-border/70 pt-3 text-xs text-muted-foreground">
                    All financial records and security preferences are isolated
                    to this Google account.
                  </p>
                </CardContent>
              </Card>

              {/* Danger Zone / Data Reset */}
              <SecuritySettingsPanel section="data" />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
