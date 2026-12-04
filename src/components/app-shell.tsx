"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useTheme } from "next-themes";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import {
  ArrowLeftRight,
  BarChart3,
  CreditCard as CardIcon,
  Gift,
  Handshake,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  Repeat,
  Sun,
  Wallet,
  X,
} from "lucide-react";
import { refreshDataAction } from "@/app/actions/finance";
import { cn } from "@/lib/utils";
import type { CreditCard, DebitAccount } from "@/types/finance";
import {
  InstallAppButton,
  OfflineBanner,
  PwaRegistrar,
  useOnlineStatus,
} from "./pwa-register";
import { TransactionFormModal } from "./quick-add-modal";
import { Button } from "./ui/primitives";

const NAV_GROUPS = [
  {
    title: "Workspace",
    items: [
      {
        href: "/",
        label: "Overview",
        subtitle: "Net cash flow, dues & trends",
        icon: LayoutDashboard,
      },
      {
        href: "/transactions",
        label: "Transactions",
        subtitle: "Search, edit, import & export",
        icon: ArrowLeftRight,
      },
    ],
  },
  {
    title: "Accounts & Credit",
    items: [
      {
        href: "/cards",
        label: "Credit Cards",
        subtitle: "Limits, utilization & due dates",
        icon: CardIcon,
      },
      {
        href: "/accounts",
        label: "Bank & Debit",
        subtitle: "Liquid balances & cash accounts",
        icon: Wallet,
      },
      {
        href: "/loans",
        label: "Loans & EMIs",
        subtitle: "Installments & payoff progress",
        icon: Landmark,
      },
      {
        href: "/debts",
        label: "Personal Debts",
        subtitle: "Money lent & borrowed IOUs",
        icon: Handshake,
      },
    ],
  },
  {
    title: "Insights & Recurring",
    items: [
      {
        href: "/subscriptions",
        label: "Subscriptions",
        subtitle: "Renewals & monthly run-rate",
        icon: Repeat,
      },
      {
        href: "/rewards",
        label: "Rewards & Gift Cards",
        subtitle: "Cashback, points & balances",
        icon: Gift,
      },
      {
        href: "/reports",
        label: "Reports & Budgets",
        subtitle: "Period analytics, budgets & PDF",
        icon: BarChart3,
      },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

function NavList({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate: () => void;
}) {
  return (
    <nav aria-label="Sidebar navigation" className="space-y-3 px-2.5 py-2.5">
      {NAV_GROUPS.map((group, idx) => (
        <div
          key={group.title}
          className={cn(
            "space-y-0.5",
            idx > 0 && "border-t border-border/50 pt-2.5"
          )}
        >
          <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/75">
            {group.title}
          </p>
          {group.items.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-all",
                  active
                    ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/25"
                    : "text-muted-foreground hover:bg-accent/80 hover:text-foreground"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-transform group-hover:scale-105",
                    active ? "text-white" : ""
                  )}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function SidebarNavScroll({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [edges, setEdges] = useState({ up: false, down: false });
  const [scrolling, setScrolling] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const updateEdges = () => {
      const up = el.scrollTop > 4;
      const down = el.scrollTop + el.clientHeight < el.scrollHeight - 4;
      setEdges((prev) =>
        prev.up === up && prev.down === down ? prev : { up, down }
      );
    };

    const raf = requestAnimationFrame(updateEdges);
    const ro = new ResizeObserver(updateEdges);
    ro.observe(el);
    if (el.firstElementChild) {
      ro.observe(el.firstElementChild);
    }

    const onScroll = () => {
      updateEdges();
      setScrolling(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setScrolling(false), 900);
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("scroll", onScroll);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const activeEl = el.querySelector<HTMLElement>('[aria-current="page"]');
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 z-10 h-6 bg-gradient-to-b from-card via-card/75 to-transparent transition-opacity duration-200",
          edges.up ? "opacity-100" : "opacity-0"
        )}
      />
      <div
        ref={scrollRef}
        data-scrolling={scrolling ? "true" : undefined}
        className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5"
      >
        <NavList pathname={pathname} onNavigate={onNavigate} />
      </div>
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 z-10 h-6 bg-gradient-to-t from-card via-card/75 to-transparent transition-opacity duration-200",
          edges.down ? "opacity-100" : "opacity-0"
        )}
      />
    </div>
  );
}

function SidebarUserFooter({
  name,
  email,
  initial,
  mobile = false,
}: {
  name?: string | null;
  email: string;
  initial: string;
  mobile?: boolean;
}) {
  return (
    <div
      className={cn(
        "shrink-0 border-t border-border/80 p-2.5",
        mobile && "pb-[calc(0.625rem+env(safe-area-inset-bottom))]"
      )}
    >
      <div className="flex items-center gap-2 rounded-xl bg-muted/50 px-2.5 py-1.5">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-foreground">
            {name || "Owner"}
          </p>
          {email && (
            <p className="truncate text-[10px] text-muted-foreground">
              {email}
            </p>
          )}
        </div>
        <InstallAppButton compact />
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
          onClick={() => signOut({ callbackUrl: "/login" })}
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

const emptySubscribe = () => () => {};

export function AppShell({
  children,
  creditCards,
  debitAccounts,
}: {
  children: React.ReactNode;
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
}) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isDark = mounted && resolvedTheme === "dark";
  const online = useOnlineStatus();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [isRefreshing, startRefresh] = useTransition();

  const currentNav = ALL_NAV_ITEMS.find((i) => i.href === pathname);
  const userEmail = session?.user?.email || "";
  const userInitial = (
    session?.user?.name?.[0] ||
    userEmail[0] ||
    "F"
  ).toUpperCase();

  return (
    <div className="flex min-h-screen bg-background">
      <PwaRegistrar />

      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border/80 bg-card/75 backdrop-blur-xl lg:flex">
        <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-border/80 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 text-xs font-bold text-white shadow-sm shadow-indigo-500/30">
            FL
          </div>
          <div className="min-w-0">
            <span className="block text-sm font-semibold tracking-tight">
              FinLedger
            </span>
            <span className="block text-[10px] text-muted-foreground">
              Personal Finance OS
            </span>
          </div>
          <span
            className={cn(
              "ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
              online
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                online ? "bg-emerald-500" : "bg-amber-500"
              )}
            />
            {online ? "Live" : "Offline"}
          </span>
        </div>

        <SidebarNavScroll
          pathname={pathname}
          onNavigate={() => setMobileOpen(false)}
        />

        <SidebarUserFooter
          name={session?.user?.name}
          email={userEmail}
          initial={userInitial}
        />
      </aside>

      {/* Mobile Full Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-card shadow-2xl">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 text-xs font-bold text-white">
                  FL
                </div>
                <div>
                  <span className="block text-sm font-semibold">FinLedger</span>
                  <span className="block text-[10px] text-muted-foreground">
                    {online ? "Sheets Synced" : "Offline Mode"}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                className="rounded-xl p-2 text-muted-foreground hover:bg-accent"
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <SidebarNavScroll
              pathname={pathname}
              onNavigate={() => setMobileOpen(false)}
            />

            <SidebarUserFooter
              name={session?.user?.name}
              email={userEmail}
              initial={userInitial}
              mobile
            />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <OfflineBanner />

        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border/80 bg-background/85 px-4 shadow-sm shadow-black/[0.02] backdrop-blur-xl lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2 text-foreground hover:bg-accent lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold tracking-tight sm:text-base">
                {currentNav?.label ?? "FinLedger"}
              </h1>
              {currentNav?.subtitle && (
                <p className="hidden truncate text-[11px] text-muted-foreground sm:block">
                  {currentNav.subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="lg:hidden">
              <InstallAppButton compact />
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={isRefreshing}
              onClick={() =>
                startRefresh(async () => {
                  await refreshDataAction();
                })
              }
              title="Refresh data from Google Sheets"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")}
              />
              <span className="hidden sm:inline">
                {isRefreshing ? "Syncing..." : "Sync Sheet"}
              </span>
            </Button>
            <Button
              variant="default"
              size="sm"
              className="hidden lg:inline-flex"
              onClick={() => setQuickAddOpen(true)}
            >
              <Plus className="h-4 w-4" />
              <span>Add Transaction</span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(isDark ? "light" : "dark")}
              aria-label="Toggle theme"
              title="Toggle light/dark theme"
            >
              {isDark ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-center border-t border-border/80 bg-card/90 px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden"
      >
        {[
          { href: "/", label: "Home", icon: LayoutDashboard },
          { href: "/transactions", label: "Ledger", icon: ArrowLeftRight },
        ].map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium transition-colors",
                active
                  ? "text-indigo-600 dark:text-indigo-400"
                  : "text-muted-foreground"
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            aria-label="Add transaction"
            className="-mt-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-lg shadow-indigo-600/35 transition active:scale-95"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>

        {[
          { href: "/cards", label: "Cards", icon: CardIcon },
          { href: "/reports", label: "Reports", icon: BarChart3 },
        ].map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium transition-colors",
                active
                  ? "text-indigo-600 dark:text-indigo-400"
                  : "text-muted-foreground"
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {quickAddOpen && (
        <TransactionFormModal
          open={quickAddOpen}
          onClose={() => setQuickAddOpen(false)}
          creditCards={creditCards}
          debitAccounts={debitAccounts}
        />
      )}
    </div>
  );
}
