import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || "INR";
const LOCALE = process.env.NEXT_PUBLIC_LOCALE || "en-IN";

export interface CurrencyDisplayParts {
  symbol: string;
  whole: string;
  fraction: string;
  isNegative: boolean;
}

export function getCurrencySymbol(): string {
  try {
    const part = new Intl.NumberFormat(LOCALE, {
      style: "currency",
      currency: CURRENCY,
      maximumFractionDigits: 0,
    })
      .formatToParts(0)
      .find((p) => p.type === "currency");
    return part?.value || CURRENCY;
  } catch {
    return CURRENCY;
  }
}

export function getCurrencyDisplayParts(
  amount: number,
  options?: { fixedDecimals?: boolean }
): CurrencyDisplayParts {
  const safe = Number.isFinite(amount) ? amount : 0;
  const fixedDecimals = options?.fixedDecimals ?? false;
  const abs = Math.abs(safe);
  const minFractionDigits = fixedDecimals ? 2 : abs % 1 === 0 ? 0 : 2;
  const parts = new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency: CURRENCY,
    minimumFractionDigits: minFractionDigits,
    maximumFractionDigits: 2,
  }).formatToParts(abs);

  let symbol = "";
  let whole = "";
  let fraction = "";
  let inFraction = false;

  for (const part of parts) {
    if (part.type === "currency") {
      symbol += part.value;
    } else if (part.type === "integer" || part.type === "group") {
      whole += part.value;
    } else if (part.type === "decimal") {
      inFraction = true;
      fraction += part.value;
    } else if (part.type === "fraction" && inFraction) {
      fraction += part.value;
    }
  }

  return {
    symbol: symbol || CURRENCY,
    whole: whole || "0",
    fraction,
    isNegative: safe < 0,
  };
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency: CURRENCY,
    maximumFractionDigits: 2,
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
  }).format(safe);
}

export function formatCompactCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency: CURRENCY,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(safe);
}

export function formatDate(isoDate: string): string {
  if (!isoDate) return "—";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString(LOCALE, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(
  isoDateTime: string,
  timeFormat: "12H" | "24H"
): string {
  if (!isoDateTime) return "";
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return isoDateTime;
  return new Intl.DateTimeFormat(LOCALE, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: timeFormat === "12H" ? "numeric" : "2-digit",
    minute: "2-digit",
    hour12: timeFormat === "12H",
    timeZone: process.env.NEXT_PUBLIC_TIMEZONE || "Asia/Kolkata",
  }).format(date);
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase();
  return `${prefix}_${ts}_${rand}`;
}

export function todayISO(
  timeZone = process.env.NEXT_PUBLIC_TIMEZONE || "Asia/Kolkata"
): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
}

export function getTransactionAmountClass(
  type: "EXPENSE" | "INCOME" | "RENT" | "TRANSFER"
): string {
  if (type === "INCOME") return "text-emerald-600 dark:text-emerald-400";
  if (type === "EXPENSE" || type === "RENT") {
    return "text-brand-600 dark:text-brand-400";
  }
  return "text-foreground";
}
