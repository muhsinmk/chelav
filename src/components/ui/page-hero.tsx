"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";
import {
  ArrowDownToLine,
  ArrowRightLeft,
  ArrowUpFromLine,
  Eye,
  EyeOff,
  LayoutGrid,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useBiometricSecurity } from "../biometric-lock";
import { useShell } from "../shell-context";
import { CurrencyAmount } from "./currency";

/* Hide-balance preference, remembered per user on each device and shared by every page */
const HIDE_KEY = "chelav-hide-balance";
const listeners = new Set<() => void>();
const hiddenFallbackByUser = new Map<string, boolean>();

function scopeHideKey(email: string): string {
  const normalized = email.trim().toLowerCase();
  return normalized ? `${HIDE_KEY}:${normalized}` : HIDE_KEY;
}

function readHidden(email: string) {
  const key = scopeHideKey(email);
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return hiddenFallbackByUser.get(key) ?? false;
  }
}

function writeHidden(next: boolean, email: string) {
  const key = scopeHideKey(email);
  hiddenFallbackByUser.set(key, next);
  try {
    window.localStorage.setItem(key, next ? "1" : "0");
  } catch {
    // Storage may be blocked; keep the in-memory value
  }
  listeners.forEach((l) => l());
}

function subscribeHidden(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useHiddenBalance() {
  const { data: session } = useSession();
  const email = session?.user?.email?.trim().toLowerCase() ?? "";
  const getSnapshot = useCallback(() => readHidden(email), [email]);
  const hidden = useSyncExternalStore(
    subscribeHidden,
    getSnapshot,
    () => false
  );
  const toggle = useCallback(
    () => writeHidden(!hidden, email),
    [hidden, email]
  );
  return [hidden, toggle] as const;
}

export function HeroLabel({ children }: { children: React.ReactNode }) {
  const [hidden, toggle] = useHiddenBalance();
  const { enabled, requestActionVerification } = useBiometricSecurity();

  const handleToggle = () => {
    if (!hidden) {
      toggle();
      return;
    }
    if (enabled) {
      requestActionVerification({
        title: "Show Hidden Balances",
        subtitle:
          "Verify with biometrics or your app password to reveal amounts.",
        onSuccess: toggle,
      });
      return;
    }
    toggle();
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={hidden}
      title={hidden ? "Show amounts" : "Hide amounts"}
      className="inline-flex items-center gap-2 text-[13px] text-muted-foreground"
    >
      {children}
      {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </button>
  );
}

/** Large balance with unified currency symbol & dimmed decimals, followed by an optional suffix. */
export function HeroAmount({
  value,
  suffix,
  className,
}: {
  value: number;
  suffix?: React.ReactNode;
  className?: string;
}) {
  const [hidden] = useHiddenBalance();
  const absDigits = Math.abs(Math.trunc(value)).toString().length;

  return (
    <div
      className={cn(
        "mt-0.5 flex flex-wrap items-center justify-center gap-2",
        className
      )}
    >
      <p
        className={cn(
          "font-bold tracking-tight tabular-nums",
          absDigits >= 7
            ? "text-[28px] sm:text-[32px]"
            : "text-[32px] leading-tight sm:text-[39px]"
        )}
      >
        <CurrencyAmount value={value} variant="hero" masked={hidden} />
      </p>
      {suffix}
    </div>
  );
}

export interface HeroAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  primary?: boolean;
  disabled?: boolean;
}

/** Frosted panel of round buttons, as on the Home screen. */
export function ActionPanel({
  actions,
  className,
}: {
  actions: HeroAction[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "glass-wine grid grid-cols-4 rounded-[22px] px-1.5 pb-3 pt-3.5 backdrop-blur-2xl",
        className
      )}
    >
      {actions.map(({ label, icon: Icon, onClick, primary, disabled }) => (
        <button
          key={label}
          type="button"
          onClick={onClick}
          disabled={disabled}
          className="group flex min-w-0 flex-col items-center gap-1.5 px-0.5 disabled:opacity-40 sm:gap-2"
        >
          <span
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full transition group-active:scale-95 sm:h-[51px] sm:w-[51px]",
              primary ? "btn-red" : "bg-foreground/10"
            )}
          >
            <Icon
              className="h-5 w-5 sm:h-[22px] sm:w-[22px]"
              strokeWidth={1.75}
            />
          </span>
          <span
            className={cn(
              "max-w-full truncate text-center text-[10px] font-medium leading-tight sm:text-[11px]",
              primary ? "text-foreground" : "text-muted-foreground"
            )}
          >
            {label}
          </span>
        </button>
      ))}
    </div>
  );
}

/** The shortcut buttons every page offers next to its own main action. */
export function useCommonActions() {
  const { openQuickAdd, openMenu } = useShell();
  return {
    income: {
      label: "Income",
      icon: ArrowDownToLine,
      onClick: () => openQuickAdd("INCOME"),
    },
    expense: {
      label: "Expense",
      icon: ArrowUpFromLine,
      onClick: () => openQuickAdd("EXPENSE"),
    },
    transfer: {
      label: "Transfer",
      icon: ArrowRightLeft,
      onClick: () => openQuickAdd("TRANSFER"),
    },
    more: { label: "More", icon: LayoutGrid, onClick: openMenu },
  };
}

export interface HeroStat {
  label: string;
  value: number;
  tone?: "positive" | "negative";
}

export function PageHero({
  label,
  value,
  note,
  stats,
  actions,
}: {
  label: string;
  value: number;
  note?: string;
  stats?: HeroStat[];
  actions: HeroAction[];
}) {
  const [hidden] = useHiddenBalance();

  return (
    <section className="w-full max-w-none space-y-4 lg:glass lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-center lg:gap-6 lg:space-y-0 lg:rounded-[26px] lg:p-6">
      <div className="min-w-0 space-y-4">
        <div className="pt-1 text-center lg:pt-0 lg:text-left">
          <HeroLabel>{label}</HeroLabel>
          <HeroAmount value={value} className="lg:justify-start" />
          {note && <p className="text-xs text-muted-foreground">{note}</p>}
        </div>

        {stats && (
          <div className="grid grid-cols-2 gap-3 lg:max-w-lg">
            {stats.map((s) => (
              <div
                key={s.label}
                className="glass rounded-[18px] px-3.5 py-2.5 sm:px-4"
              >
                <p className="text-[11px] text-muted-foreground">{s.label}</p>
                <p
                  className={cn(
                    "truncate text-sm font-semibold tabular-nums sm:text-[15px]",
                    s.tone === "positive" && "text-emerald-500",
                    s.tone === "negative" && "text-brand-400"
                  )}
                >
                  <CurrencyAmount value={s.value} masked={hidden} />
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <ActionPanel actions={actions} className="lg:w-full" />
    </section>
  );
}
