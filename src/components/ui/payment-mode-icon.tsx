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

export function UpiLogoSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" fill="#FFFFFF" />
      {/* Official NPCI UPI grey italicized wordmark + orange & green triangles */}
      <path
        d="M12.0 22.0 H15.5 L10.3 37.7 H16.0 L21.2 22.0 H24.7 L18.2 41.5 H5.5 L12.0 22.0 Z"
        fill="#707072"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M27.0 22.0 H39.4 L35.4 34.4 H26.4 L24.0 41.5 H20.5 L27.0 22.0 Z M29.8 25.6 L28.1 30.8 H33.0 L34.7 25.6 H29.8 Z"
        fill="#707072"
      />
      <polygon
        points="41.8,22.0 45.3,22.0 38.8,41.5 35.3,41.5"
        fill="#707072"
      />
      <polygon points="52.5,20.5 54.8,32.8 42.8,43.0" fill="#F37021" />
      <polygon points="55.6,21.0 58.6,32.8 46.2,42.8" fill="#008B45" />
    </svg>
  );
}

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
          "inline-flex shrink-0 items-center justify-center overflow-hidden bg-white shadow-sm ring-1 ring-black/15 dark:ring-white/20",
          SIZE_CLASSES[size],
          className
        )}
      >
        <UpiLogoSvg className="h-full w-full" />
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
