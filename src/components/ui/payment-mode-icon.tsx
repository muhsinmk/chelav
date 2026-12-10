"use client";

import { Banknote, CreditCard, Landmark, WalletCards } from "lucide-react";
import { formatPaymentModeLabel } from "@/lib/finance-logic";
import { cn } from "@/lib/utils";
import type { PaymentMode } from "@/types/finance";

type ModeIconSize = "xs" | "sm";

const SIZE_CLASSES: Record<ModeIconSize, string> = {
  xs: "h-6 w-6 rounded-[7px]",
  sm: "h-8 w-8 rounded-[10px]",
};

const GLYPH_CLASSES: Record<ModeIconSize, string> = {
  xs: "h-3.5 w-3.5",
  sm: "h-4 w-4",
};

export function PaymentModeIcon({
  mode,
  size = "xs",
  className,
}: {
  mode: PaymentMode | string;
  size?: ModeIconSize;
  className?: string;
}) {
  const normalized = String(mode || "").toUpperCase();
  const title = formatPaymentModeLabel(normalized);

  if (normalized === "UPI") {
    return (
      <span
        title={title}
        className={cn(
          "inline-flex shrink-0 items-center justify-center bg-white/95 shadow-sm ring-1 ring-black/15 dark:ring-white/20",
          SIZE_CLASSES[size],
          className
        )}
      >
        <svg
          viewBox="0 0 24 24"
          className={size === "xs" ? "h-4 w-4" : "h-5 w-5"}
          aria-hidden="true"
        >
          {/* NPCI UPI double-chevron emblem */}
          <path
            d="M5.5 4.5 13 12 5.5 19.5h4L17 12 9.5 4.5h-4Z"
            fill="#097939"
          />
          <path
            d="M10.5 4.5 18 12l-7.5 7.5h4L22 12l-7.5-7.5h-4Z"
            fill="#EC671A"
          />
        </svg>
      </span>
    );
  }

  if (normalized === "CREDIT_CARD") {
    return (
      <span
        title={title}
        className={cn(
          "inline-flex shrink-0 items-center justify-center bg-brand-500/15 text-brand-500 ring-1 ring-brand-500/30",
          SIZE_CLASSES[size],
          className
        )}
      >
        <CreditCard className={GLYPH_CLASSES[size]} />
      </span>
    );
  }

  if (normalized === "DEBIT_CARD") {
    return (
      <span
        title={title}
        className={cn(
          "inline-flex shrink-0 items-center justify-center bg-sky-500/15 text-sky-500 ring-1 ring-sky-500/30",
          SIZE_CLASSES[size],
          className
        )}
      >
        <WalletCards className={GLYPH_CLASSES[size]} />
      </span>
    );
  }

  if (normalized === "BANK_TRANSFER") {
    return (
      <span
        title={title}
        className={cn(
          "inline-flex shrink-0 items-center justify-center bg-indigo-500/15 text-indigo-500 ring-1 ring-indigo-500/30",
          SIZE_CLASSES[size],
          className
        )}
      >
        <Landmark className={GLYPH_CLASSES[size]} />
      </span>
    );
  }

  return (
    <span
      title={title}
      className={cn(
        "inline-flex shrink-0 items-center justify-center bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30",
        SIZE_CLASSES[size],
        className
      )}
    >
      <Banknote className={GLYPH_CLASSES[size]} />
    </span>
  );
}
