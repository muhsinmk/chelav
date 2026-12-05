import type { CardNetwork } from "@/types/finance";
import { cn } from "@/lib/utils";

export interface CardNetworkOption {
  id: CardNetwork;
  label: string;
}

export const CARD_NETWORK_OPTIONS: CardNetworkOption[] = [
  { id: "VISA", label: "Visa" },
  { id: "RUPAY", label: "RuPay" },
  { id: "MASTERCARD", label: "Mastercard" },
  { id: "AMEX", label: "Amex" },
  { id: "DINERS", label: "Diners" },
  { id: "OTHER", label: "Other" },
];

export function resolveCardNetwork(
  explicit?: string | null,
  ...hints: Array<string | undefined | null>
): CardNetwork | undefined {
  const normalized = explicit?.trim().toUpperCase();
  if (
    normalized === "VISA" ||
    normalized === "MASTERCARD" ||
    normalized === "RUPAY" ||
    normalized === "AMEX" ||
    normalized === "DINERS" ||
    normalized === "OTHER"
  ) {
    return normalized;
  }

  const combined = hints.filter(Boolean).join(" ").toLowerCase();
  if (!combined) return undefined;
  if (combined.includes("rupay")) return "RUPAY";
  if (combined.includes("mastercard") || combined.includes("master card")) {
    return "MASTERCARD";
  }
  if (combined.includes("amex") || combined.includes("american express")) {
    return "AMEX";
  }
  if (combined.includes("diners")) return "DINERS";
  if (combined.includes("visa")) return "VISA";
  return undefined;
}

export function CardNetworkLogo({
  network,
  size = "md",
  className,
}: {
  network?: CardNetwork | string | null;
  size?: "sm" | "md";
  className?: string;
}) {
  const net = resolveCardNetwork(network);
  if (!net || net === "OTHER") return null;

  const sizeClass = size === "sm" ? "h-5" : "h-6";

  if (net === "VISA") {
    return (
      <span
        title="Visa"
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-md bg-white/95 px-1.5 shadow-sm ring-1 ring-black/10",
          sizeClass,
          className
        )}
      >
        <svg viewBox="0 0 64 22" className="h-3.5 w-auto" aria-label="Visa">
          <path d="M5 3.5h8l1.2 2.2H4.2z" fill="#F7B600" />
          <text
            x="32"
            y="16.5"
            textAnchor="middle"
            fill="#1A1F71"
            fontSize="14.5"
            fontWeight="900"
            fontStyle="italic"
            fontFamily="system-ui, -apple-system, sans-serif"
            letterSpacing="-0.4"
          >
            VISA
          </text>
        </svg>
      </span>
    );
  }

  if (net === "RUPAY") {
    return (
      <span
        title="RuPay"
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-md bg-white/95 px-1.5 shadow-sm ring-1 ring-black/10",
          sizeClass,
          className
        )}
      >
        <svg viewBox="0 0 74 22" className="h-3.5 w-auto" aria-label="RuPay">
          <text
            x="4"
            y="16"
            fill="#1D2B64"
            fontSize="12.5"
            fontWeight="800"
            fontStyle="italic"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            RuPay
          </text>
          <polygon points="48,4 58,11 48,18 52,11" fill="#F37021" />
          <polygon points="56,4 66,11 56,18 60,11" fill="#008B45" />
        </svg>
      </span>
    );
  }

  if (net === "MASTERCARD") {
    return (
      <span
        title="Mastercard"
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-md bg-black/45 px-1.5 backdrop-blur-sm ring-1 ring-white/15",
          sizeClass,
          className
        )}
      >
        <svg viewBox="0 0 38 24" className="h-4 w-auto" aria-label="Mastercard">
          <circle cx="13" cy="12" r="8.5" fill="#EB001B" />
          <circle cx="25" cy="12" r="8.5" fill="#F79E1B" fillOpacity="0.92" />
          <path
            d="M19 5.3a8.5 8.5 0 0 1 0 13.4 8.5 8.5 0 0 1 0-13.4Z"
            fill="#FF5F00"
          />
        </svg>
      </span>
    );
  }

  if (net === "AMEX") {
    return (
      <span
        title="American Express"
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-md bg-[#2E77BC] px-1.5 shadow-sm ring-1 ring-white/25",
          sizeClass,
          className
        )}
      >
        <svg
          viewBox="0 0 54 20"
          className="h-3.5 w-auto"
          aria-label="American Express"
        >
          <text
            x="27"
            y="14"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="11"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
            letterSpacing="0.8"
          >
            AMEX
          </text>
        </svg>
      </span>
    );
  }

  return (
    <span
      title="Diners Club"
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md bg-white/95 px-1.5 shadow-sm ring-1 ring-black/10",
        sizeClass,
        className
      )}
    >
      <svg
        viewBox="0 0 68 22"
        className="h-3.5 w-auto"
        aria-label="Diners Club"
      >
        <circle
          cx="11"
          cy="11"
          r="7.5"
          fill="none"
          stroke="#0079BE"
          strokeWidth="2.2"
        />
        <rect x="9.5" y="5.5" width="3" height="11" rx="1" fill="#0079BE" />
        <text
          x="22"
          y="15"
          fill="#0F172A"
          fontSize="10.5"
          fontWeight="800"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          Diners
        </text>
      </svg>
    </span>
  );
}
