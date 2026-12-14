"use client";

import Image from "next/image";
import Link, { useLinkStatus } from "next/link";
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
  Bell,
  Compass,
  Database,
  Gift,
  Handshake,
  HelpCircle,
  History,
  House,
  type LucideIcon,
  ReceiptText,
  Landmark,
  LayoutDashboard,
  LogOut,
  Moon,
  PieChart,
  Plus,
  RefreshCw,
  Repeat,
  Settings,
  ShieldCheck,
  Sun,
  Tags,
  Wallet,
  X,
} from "lucide-react";
import { refreshDataAction } from "@/app/actions/finance";
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  TRANSFER_CATEGORIES,
} from "@/lib/constants";
import { getCreditCardDueReminders } from "@/lib/finance-logic";
import { saveOfflineMetaProfile } from "@/lib/offline-queue";
import { cn, formatCurrency } from "@/lib/utils";
import type {
  CategoryItem,
  CreditCard,
  DebitAccount,
  TransactionType,
} from "@/types/finance";
import { InstallAppButton, PwaRegistrar } from "./pwa-register";
import { ConnectionSyncBanner, useOfflineSync } from "./offline-sync";
import {
  AppPermissionsPrompt,
  useNotificationPermission,
} from "./pwa-permissions";
import { AppTour } from "./app-tour";
import { useBiometricSecurity } from "./biometric-lock";
import { TransactionFormModal } from "./quick-add-modal";
import { ShellContext } from "./shell-context";
import { LogoMark } from "./ui/logo";
import { getRouteSkeleton } from "./ui/page-skeletons";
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
        href: "/budgets",
        label: "Budgets",
        subtitle: "Monthly spending limits & alerts",
        icon: PieChart,
      },
      {
        href: "/reports",
        label: "Reports",
        subtitle: "Period analytics & PDF exports",
        icon: BarChart3,
      },
      {
        href: "/categories",
        label: "Category Master",
        subtitle: "Manage expense, income & transfer groups",
        icon: Tags,
      },
      {
        href: "/settings",
        label: "Settings",
        subtitle: "App password, biometrics & data",
        icon: Settings,
      },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

const ROUTE_META: Record<
  string,
  { label: string; subtitle?: string; icon: LucideIcon }
> = {
  "/transactions/history": {
    label: "Payment History",
    subtitle: "Complete chronological record of all transactions",
    icon: History,
  },
};

function isRouteActive(currentPath: string, itemHref: string) {
  if (itemHref === "/") return currentPath === "/";
  return currentPath === itemHref || currentPath.startsWith(`${itemHref}/`);
}

const emptySubscribe = () => () => {};

function LinkPendingHint({ active }: { active: boolean }) {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={cn(
        "ml-auto h-1.5 w-1.5 shrink-0 rounded-full transition-opacity duration-150",
        active ? "bg-white/90" : "bg-brand-400",
        pending ? "animate-ping opacity-100" : "opacity-0"
      )}
    />
  );
}

function NavList({
  pathname,
  onNavigate,
  onOpenTour,
  animateItems,
}: {
  pathname: string;
  onNavigate: (href: string) => void;
  onOpenTour?: () => void;
  animateItems?: boolean;
}) {
  return (
    <nav aria-label="Sidebar navigation" className="space-y-3 px-2.5 py-2.5">
      {NAV_GROUPS.map((group, idx) => {
        const groupOffset = NAV_GROUPS.slice(0, idx).reduce(
          (sum, g) => sum + g.items.length,
          0
        );
        return (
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
            {group.items.map((item, itemIdx) => {
              const active = isRouteActive(pathname, item.href);
              const Icon = item.icon;
              const staggerDelay = Math.min((groupOffset + itemIdx) * 22, 220);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => onNavigate(item.href)}
                  aria-current={active ? "page" : undefined}
                  style={
                    animateItems !== undefined
                      ? {
                          transitionDelay: animateItems
                            ? `${staggerDelay}ms`
                            : "0ms",
                        }
                      : undefined
                  }
                  className={cn(
                    "group relative flex items-center gap-2.5 rounded-full px-3.5 py-2.5 text-[13px] font-medium transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]",
                    animateItems === true && "translate-x-0 opacity-100",
                    animateItems === false && "-translate-x-3 opacity-0",
                    active
                      ? "btn-red"
                      : "text-muted-foreground hover:translate-x-0.5 hover:bg-accent/80 hover:text-foreground"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110",
                      active ? "text-white" : ""
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                  <LinkPendingHint active={active} />
                </Link>
              );
            })}
          </div>
        );
      })}
      {onOpenTour && (
        <div className="border-t border-border/50 pt-2.5">
          <button
            type="button"
            onClick={onOpenTour}
            className="group flex w-full items-center gap-2.5 rounded-full px-3.5 py-2.5 text-left text-[13px] font-medium text-muted-foreground transition-all duration-200 hover:translate-x-0.5 hover:bg-accent/80 hover:text-foreground active:scale-[0.97]"
          >
            <Compass className="h-4 w-4 shrink-0 text-brand-400 transition-transform duration-200 group-hover:scale-110" />
            <span className="truncate">App Tour &amp; Guide</span>
          </button>
        </div>
      )}
    </nav>
  );
}

function SidebarNavScroll({
  pathname,
  onNavigate,
  onOpenTour,
  animateItems,
}: {
  pathname: string;
  onNavigate: (href: string) => void;
  onOpenTour?: () => void;
  animateItems?: boolean;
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
        <NavList
          pathname={pathname}
          onNavigate={onNavigate}
          onOpenTour={onOpenTour}
          animateItems={animateItems}
        />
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

const BOTTOM_NAV = [
  { href: "/", label: "Home", icon: House },
  { href: "/cards", label: "Card", icon: CardIcon },
  { href: "/transactions", label: "Payments", icon: ReceiptText },
  { href: "/accounts", label: "Assets", icon: Wallet },
];

function DueBell({
  creditCards,
  onNavigate,
}: {
  creditCards: CreditCard[];
  onNavigate?: (href: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const notifPerm = useNotificationPermission();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const dues = mounted
    ? getCreditCardDueReminders(creditCards).filter((r) => r.daysLeft <= 7)
    : [];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Card bill reminders (${dues.length})`}
        className="relative flex h-9 w-9 items-center justify-center rounded-full hover:bg-accent/60"
      >
        <Bell className="h-5 w-5" />
        {dues.length > 0 && (
          <span className="absolute right-2.5 top-2 h-2 w-2 rounded-full bg-brand-500 ring-2 ring-background" />
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="sheet absolute right-0 top-12 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-3xl p-4">
            <p className="text-sm font-semibold">Due in the next 7 days</p>
            {dues.length === 0 ? (
              <p className="py-4 text-xs text-muted-foreground">
                No card bills due this week.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {dues.map((r) => (
                  <li
                    key={r.cardId}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {r.cardName}
                        {r.last4 ? ` ·· ${r.last4}` : ""}
                      </span>
                      <span className="text-muted-foreground">
                        {r.daysLeft <= 0 ? "Due today" : `In ${r.daysLeft}d`}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(r.usedAmount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href="/cards"
              onClick={() => {
                setOpen(false);
                onNavigate?.("/cards");
              }}
              className="mt-2 block text-xs font-medium text-brand-400"
            >
              Open cards
            </Link>
            {(notifPerm === "default" || notifPerm === "denied") && (
              <Link
                href="/settings#permissions"
                onClick={() => {
                  setOpen(false);
                  onNavigate?.("/settings");
                }}
                className="mt-2.5 block rounded-xl border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
              >
                {notifPerm === "denied"
                  ? "Alerts blocked — check Settings"
                  : "Notifications off — allow in Settings"}
              </Link>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function ProfileAvatar({
  image,
  name,
  initial,
  className,
}: {
  image?: string | null;
  name?: string | null;
  initial: string;
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);

  return (
    <span
      className={cn(
        "btn-red flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold",
        className
      )}
    >
      {image && !imgError ? (
        <Image
          src={image}
          alt={name || "Profile"}
          width={40}
          height={40}
          unoptimized
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        initial
      )}
    </span>
  );
}

function SidebarUserFooter({
  image,
  name,
  email,
  initial,
  mobile = false,
  onAfterAction,
}: {
  image?: string | null;
  name?: string | null;
  email: string;
  initial: string;
  mobile?: boolean;
  onAfterAction?: () => void;
}) {
  const { enabled: biometricEnabled, openSecurityModal } =
    useBiometricSecurity();
  const { clearUserOutbox } = useOfflineSync();

  return (
    <div
      className={cn(
        "shrink-0 border-t border-border/80 p-2.5",
        mobile && "pb-[calc(0.625rem+env(safe-area-inset-bottom))]"
      )}
    >
      <div className="glass flex items-center gap-1.5 rounded-full py-1.5 pl-1.5 pr-2">
        <ProfileAvatar
          image={image}
          name={name}
          initial={initial}
          className="h-8 w-8 text-xs"
        />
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
          className={cn(
            "relative h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground",
            biometricEnabled && "text-emerald-500 hover:text-emerald-400"
          )}
          onClick={() => {
            onAfterAction?.();
            openSecurityModal();
          }}
          title="Security & Data Settings"
          aria-label="Security & Data Settings"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          {biometricEnabled && (
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
          )}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
          onClick={() => {
            void clearUserOutbox();
            void signOut({ callbackUrl: "/login" });
          }}
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function AppShell({
  children,
  creditCards,
  debitAccounts,
  categories,
}: {
  children: React.ReactNode;
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
  categories: CategoryItem[];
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickAdd, setQuickAdd] = useState<TransactionType | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [pendingNav, setPendingNav] = useState<{
    href: string;
    fromPathname: string;
  } | null>(null);
  const navTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isRefreshing, startRefresh] = useTransition();
  const { enabled: biometricEnabled, openSecurityModal } =
    useBiometricSecurity();

  const isNavigating = Boolean(
    pendingNav &&
    pendingNav.fromPathname === pathname &&
    pendingNav.href !== pathname
  );
  const effectivePathname =
    isNavigating && pendingNav ? pendingNav.href : pathname;

  // Clear pendingNav on browser/phone Back-Forward (`popstate`) and once a route commits
  useEffect(() => {
    const clearPending = () => {
      if (navTimeoutRef.current) {
        clearTimeout(navTimeoutRef.current);
        navTimeoutRef.current = null;
      }
      setPendingNav(null);
    };
    window.addEventListener("popstate", clearPending);
    return () => {
      window.removeEventListener("popstate", clearPending);
      if (navTimeoutRef.current) {
        clearTimeout(navTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  useEffect(() => {
    if (!pendingNav || pendingNav.fromPathname === pathname) return;
    const raf = requestAnimationFrame(() => {
      if (navTimeoutRef.current) {
        clearTimeout(navTimeoutRef.current);
        navTimeoutRef.current = null;
      }
      setPendingNav(null);
    });
    return () => cancelAnimationFrame(raf);
  }, [pathname, pendingNav]);

  const handleNavigate = (href: string) => {
    setMobileOpen(false);
    if (navTimeoutRef.current) {
      clearTimeout(navTimeoutRef.current);
      navTimeoutRef.current = null;
    }
    if (href === pathname) {
      setPendingNav(null);
      return;
    }
    setPendingNav({ href, fromPathname: pathname });
    navTimeoutRef.current = setTimeout(() => {
      navTimeoutRef.current = null;
      setPendingNav(null);
    }, 5000);
  };

  const currentNav =
    ALL_NAV_ITEMS.find((i) => i.href === effectivePathname) ??
    ROUTE_META[effectivePathname];
  const currentBottomNav = BOTTOM_NAV.find((i) => i.href === effectivePathname);
  const MobileHeaderIcon = currentBottomNav?.icon ?? currentNav?.icon;
  const DesktopHeaderIcon = currentNav?.icon;
  const userEmail = session?.user?.email || "";
  const userInitial = (
    session?.user?.name?.[0] ||
    userEmail[0] ||
    "F"
  ).toUpperCase();

  useEffect(() => {
    if (!userEmail) return;
    const mapCats = (
      group: "EXPENSE" | "INCOME" | "TRANSFER",
      fallback: readonly string[]
    ) => {
      const fromMaster = categories
        .filter((c) => c.type === group)
        .map((c) => c.name);
      return fromMaster.length > 0
        ? Array.from(new Set(fromMaster))
        : [...fallback];
    };
    void saveOfflineMetaProfile({
      userEmail,
      updatedAt: new Date().toISOString(),
      creditCards: creditCards.map((c) => ({
        id: c.id,
        label: c.last4 ? `${c.card_name} (••${c.last4})` : c.card_name,
        isPrimary: Boolean(c.is_primary),
      })),
      debitAccounts: debitAccounts.map((a) => ({
        id: a.id,
        label: a.last4 ? `${a.account_name} (••${a.last4})` : a.account_name,
        isPrimary: Boolean(a.is_primary),
      })),
      categories: {
        EXPENSE: mapCats("EXPENSE", EXPENSE_CATEGORIES),
        INCOME: mapCats("INCOME", INCOME_CATEGORIES),
        TRANSFER: mapCats("TRANSFER", TRANSFER_CATEGORIES),
      },
    });
  }, [userEmail, creditCards, debitAccounts, categories]);
  const isHome = effectivePathname === "/";
  const openQuickAdd = (type: TransactionType = "EXPENSE") => setQuickAdd(type);
  const openTour = () => {
    setMobileOpen(false);
    setTourStep(0);
    setTourOpen(true);
  };

  const refreshLedger = () =>
    startRefresh(async () => {
      await refreshDataAction();
    });

  const themeButton = (
    <Button
      variant="outline"
      size="icon"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label="Toggle theme"
      title="Toggle light/dark theme"
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );

  return (
    <ShellContext.Provider
      value={{
        openQuickAdd,
        openMenu: () => setMobileOpen(true),
        openTour,
        categories,
      }}
    >
      <div className="flex min-h-[100dvh]">
        <PwaRegistrar />

        {/* Desktop Sidebar */}
        <aside
          data-tour="nav-menu"
          className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border/70 bg-card/55 backdrop-blur-xl lg:flex"
        >
          <div className="flex h-20 shrink-0 items-center border-b border-border/60 px-5">
            <Link
              href="/"
              onClick={() => handleNavigate("/")}
              className="group flex min-w-0 items-center gap-3 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LogoMark className="h-10 w-10 shadow-md shadow-brand-600/20 transition-transform duration-200 group-hover:scale-[1.04]" />
              <div className="min-w-0">
                <span className="block truncate text-base font-bold tracking-tight text-foreground">
                  Chelav
                </span>
                <span className="block truncate text-[11px] font-medium text-muted-foreground/85">
                  Smart expense tracker
                </span>
              </div>
            </Link>
          </div>

          <SidebarNavScroll
            pathname={effectivePathname}
            onNavigate={handleNavigate}
            onOpenTour={openTour}
          />

          <SidebarUserFooter
            image={session?.user?.image}
            name={session?.user?.name}
            email={userEmail}
            initial={userInitial}
          />
        </aside>

        {/* Mobile Full Navigation Drawer */}
        <div
          aria-hidden={!mobileOpen}
          className={cn(
            "fixed inset-0 z-50 flex transition-[visibility] duration-300 lg:hidden",
            mobileOpen
              ? "pointer-events-auto visible"
              : "pointer-events-none invisible"
          )}
        >
          <div
            onClick={() => setMobileOpen(false)}
            className={cn(
              "fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ease-out",
              mobileOpen ? "opacity-100" : "opacity-0"
            )}
          />
          <aside
            inert={!mobileOpen || undefined}
            className={cn(
              "sheet relative z-10 flex h-full w-72 max-w-[85vw] flex-col rounded-r-[28px] pl-[env(safe-area-inset-left)] pt-[env(safe-area-inset-top)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform",
              mobileOpen ? "translate-x-0" : "-translate-x-full"
            )}
          >
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-border/70 px-4">
              <Link
                href="/"
                onClick={() => handleNavigate("/")}
                className="flex min-w-0 items-center gap-2.5"
              >
                <LogoMark className="h-9 w-9 shadow-sm shadow-brand-600/20" />
                <div className="min-w-0">
                  <span className="block truncate text-sm font-bold tracking-tight">
                    Chelav
                  </span>
                  <span className="block truncate text-[10px] text-muted-foreground">
                    Smart expense tracker
                  </span>
                </div>
              </Link>
              <div className="flex items-center gap-1.5">
                <InstallAppButton compact />
                {themeButton}
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-full p-2 text-muted-foreground transition-transform duration-150 hover:bg-accent active:scale-90"
                  aria-label="Close menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <SidebarNavScroll
              pathname={effectivePathname}
              onNavigate={handleNavigate}
              onOpenTour={openTour}
              animateItems={mobileOpen}
            />

            <SidebarUserFooter
              image={session?.user?.image}
              name={session?.user?.name}
              email={userEmail}
              initial={userInitial}
              mobile
              onAfterAction={() => setMobileOpen(false)}
            />
          </aside>
        </div>

        {/* Main Content */}
        <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
          <ConnectionSyncBanner />

          {/* Mobile header */}
          <header className="sticky top-0 z-30 grid grid-cols-[1fr_auto_1fr] items-center gap-2 bg-gradient-to-b from-background via-background/85 to-transparent pb-3 pl-[max(0.875rem,env(safe-area-inset-left))] pr-[max(0.875rem,env(safe-area-inset-right))] pt-[max(0.75rem,calc(env(safe-area-inset-top)+0.25rem))] lg:hidden">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu and profile"
              aria-expanded={mobileOpen}
              className="orb flex h-11 w-11 justify-self-start items-center justify-center rounded-full p-1 backdrop-blur-xl transition-transform duration-150 active:scale-95"
            >
              <ProfileAvatar
                image={session?.user?.image}
                name={session?.user?.name}
                initial={userInitial}
                className="h-9 w-9 text-sm"
              />
            </button>
            <h1
              className={cn(
                "flex min-w-0 max-w-full items-center justify-center gap-2 font-bold tracking-tight",
                isHome ? "text-xl" : "text-base"
              )}
            >
              {isHome ? (
                <>
                  <LogoMark className="h-7 w-7 shrink-0 rounded-[9px] shadow-sm shadow-brand-600/20" />
                  <span className="truncate">Chelav</span>
                </>
              ) : (
                <>
                  {MobileHeaderIcon && (
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] border border-brand-500/20 bg-brand-500/15 text-brand-500 dark:text-brand-400"
                    >
                      <MobileHeaderIcon className="h-4 w-4" />
                    </span>
                  )}
                  <span className="truncate">
                    {currentNav?.label ?? "Chelav"}
                  </span>
                </>
              )}
            </h1>
            <div className="orb flex h-11 items-center justify-center justify-self-end rounded-full px-1 backdrop-blur-xl">
              {!isHome && (
                <button
                  type="button"
                  onClick={() => openQuickAdd()}
                  aria-label="Add transaction"
                  className="btn-red flex h-9 w-9 items-center justify-center rounded-full"
                >
                  <Plus className="h-5 w-5" />
                </button>
              )}
              <button
                type="button"
                disabled={isRefreshing}
                onClick={refreshLedger}
                aria-label="Refresh ledger"
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-accent/60 disabled:opacity-60"
              >
                <RefreshCw
                  className={cn("h-5 w-5", isRefreshing && "animate-spin")}
                />
              </button>
              {isHome && (
                <div data-tour="due-bell">
                  <DueBell
                    creditCards={creditCards}
                    onNavigate={handleNavigate}
                  />
                </div>
              )}
            </div>
          </header>

          {/* Desktop header */}
          <header className="sticky top-0 z-30 hidden h-20 items-center justify-between gap-3 bg-gradient-to-b from-background via-background/85 to-transparent px-6 xl:px-8 lg:flex">
            <div className="flex min-w-0 items-center gap-3">
              {DesktopHeaderIcon && (
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand-500/20 bg-brand-500/15 text-brand-500 dark:text-brand-400"
                >
                  <DesktopHeaderIcon className="h-5 w-5" />
                </span>
              )}
              <div className="min-w-0">
                <h1 className="truncate text-xl font-bold tracking-tight">
                  {currentNav?.label ?? "Chelav"}
                </h1>
                {currentNav?.subtitle && (
                  <p className="truncate text-xs text-muted-foreground">
                    {currentNav.subtitle}
                  </p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 xl:inline-flex">
                <Database className="h-3 w-3" />
                <span>Neon DB</span>
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={isRefreshing}
                onClick={refreshLedger}
                title="Refresh data from Neon DB"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")}
                />
                <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
              </Button>
              <Button size="sm" onClick={() => openQuickAdd()}>
                <Plus className="h-4 w-4" />
                <span>Add Transaction</span>
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={openTour}
                aria-label="App Tour & Guide"
                title="Replay Interactive App Tour"
              >
                <HelpCircle className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={openSecurityModal}
                aria-label="Biometric App-Lock & Security"
                title="Biometric App-Lock & Security"
                className={cn(
                  "relative",
                  biometricEnabled &&
                    "border-emerald-500/40 text-emerald-500 hover:text-emerald-400"
                )}
              >
                <ShieldCheck className="h-4 w-4" />
                {biometricEnabled && (
                  <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-emerald-500" />
                )}
              </Button>
              {themeButton}
              <div data-tour="due-bell" className="orb rounded-full">
                <DueBell
                  creditCards={creditCards}
                  onNavigate={handleNavigate}
                />
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1440px] flex-1 pb-[calc(6.75rem+env(safe-area-inset-bottom))] pl-[max(0.875rem,env(safe-area-inset-left))] pr-[max(0.875rem,env(safe-area-inset-right))] pt-2 sm:px-6 lg:px-8 lg:pb-12">
            <div
              key={
                isNavigating && pendingNav
                  ? `pending:${pendingNav.href}`
                  : pathname
              }
              className="nav-view-enter"
            >
              {isNavigating && pendingNav
                ? getRouteSkeleton(pendingNav.href)
                : children}
            </div>
          </main>
        </div>

        {/* Fade content out beneath the floating tab bar */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-28 bg-gradient-to-t from-background via-background/70 to-transparent lg:hidden"
        />

        {/* Mobile floating tab bar */}
        <nav
          data-tour="nav-menu"
          aria-label="Mobile navigation"
          className="fixed bottom-[max(0.625rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] z-40 mx-auto grid max-w-lg grid-cols-4 rounded-full border border-foreground/15 bg-card/95 p-1 shadow-[0_12px_40px_-8px_rgba(0,0,0,0.6)] backdrop-blur-2xl sm:inset-x-5 lg:hidden"
        >
          {BOTTOM_NAV.map((item) => {
            const active = isRouteActive(effectivePathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => handleNavigate(item.href)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-[52px] flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-semibold transition-colors",
                  active
                    ? "bg-foreground/10 text-foreground"
                    : "text-muted-foreground"
                )}
              >
                <Icon className={cn("h-5 w-5", active && "text-brand-500")} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {quickAdd && (
          <TransactionFormModal
            open
            initialType={quickAdd}
            onClose={() => setQuickAdd(null)}
            creditCards={creditCards}
            debitAccounts={debitAccounts}
          />
        )}

        <AppTour
          open={tourOpen}
          onOpenChange={setTourOpen}
          stepIndex={tourStep}
          onStepChange={setTourStep}
        />

        <AppPermissionsPrompt tourOpen={tourOpen} />
      </div>
    </ShellContext.Provider>
  );
}
