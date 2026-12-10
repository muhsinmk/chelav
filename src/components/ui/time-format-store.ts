"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";

export type TimeFormat = "12H" | "24H";

const STORAGE_KEY = "chelav-time-format";
const listeners = new Set<() => void>();
const fallbackByUser = new Map<string, TimeFormat>();

function scopeKey(email: string) {
  const normalized = email.trim().toLowerCase();
  return normalized ? `${STORAGE_KEY}:${normalized}` : STORAGE_KEY;
}

function readTimeFormat(email: string): TimeFormat {
  const key = scopeKey(email);
  try {
    const stored = window.localStorage.getItem(key);
    return stored === "24H" || stored === "12H"
      ? stored
      : (fallbackByUser.get(key) ?? "12H");
  } catch {
    return fallbackByUser.get(key) ?? "12H";
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function writeTimeFormat(next: TimeFormat, email: string) {
  const key = scopeKey(email);
  fallbackByUser.set(key, next);
  try {
    window.localStorage.setItem(key, next);
  } catch {
    // Keep the in-memory preference when browser storage is unavailable.
  }
  listeners.forEach((listener) => listener());
}

export function useTimeFormat() {
  const { data: session } = useSession();
  const email = session?.user?.email?.trim().toLowerCase() ?? "";
  const getSnapshot = useCallback(() => readTimeFormat(email), [email]);
  const format = useSyncExternalStore(
    subscribe,
    getSnapshot,
    (): TimeFormat => "12H"
  );
  const setFormat = useCallback(
    (next: TimeFormat) => writeTimeFormat(next, email),
    [email]
  );
  return [format, setFormat] as const;
}
