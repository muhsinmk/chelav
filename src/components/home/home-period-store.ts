"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";
import type { HomePeriod } from "@/lib/finance-logic";

const HOME_PERIOD_KEY = "chelav-home-period";
const listeners = new Set<() => void>();
const fallbackByUser = new Map<string, HomePeriod>();

function scopeKey(email: string): string {
  const normalized = email.trim().toLowerCase();
  return normalized ? `${HOME_PERIOD_KEY}:${normalized}` : HOME_PERIOD_KEY;
}

function isValidHomePeriod(value: string | null): value is HomePeriod {
  return value === "WEEK" || value === "MONTH" || value === "YEAR";
}

function readHomePeriod(email: string): HomePeriod {
  const key = scopeKey(email);
  try {
    const raw = window.localStorage.getItem(key);
    return isValidHomePeriod(raw) ? raw : (fallbackByUser.get(key) ?? "MONTH");
  } catch {
    return fallbackByUser.get(key) ?? "MONTH";
  }
}

function writeHomePeriod(next: HomePeriod, email: string) {
  const key = scopeKey(email);
  fallbackByUser.set(key, next);
  try {
    window.localStorage.setItem(key, next);
  } catch {
    // Storage may be blocked; keep in-memory value
  }
  listeners.forEach((cb) => cb());
}

function subscribeHomePeriod(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Shared Home overview period preference ("WEEK" | "MONTH" | "YEAR"), scoped per user email and defaulting to "MONTH". */
export function useHomePeriod() {
  const { data: session } = useSession();
  const email = session?.user?.email?.trim().toLowerCase() ?? "";

  const getSnapshot = useCallback(() => readHomePeriod(email), [email]);
  const period = useSyncExternalStore(
    subscribeHomePeriod,
    getSnapshot,
    () => "MONTH" as const
  );

  const setPeriod = useCallback(
    (next: HomePeriod) => writeHomePeriod(next, email),
    [email]
  );

  return [period, setPeriod] as const;
}
