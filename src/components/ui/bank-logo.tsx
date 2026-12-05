"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  Building2,
  Check,
  ChevronDown,
  CreditCard as CardIcon,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  BANK_PRESETS,
  resolveBankPreset,
  type BankPreset,
} from "@/lib/bank-logos";
import { cn } from "@/lib/utils";

type LogoSize = "xs" | "sm" | "md" | "lg";

const SIZE_CLASSES: Record<LogoSize, string> = {
  xs: "h-6 w-6 rounded-lg",
  sm: "h-8 w-8 rounded-xl",
  md: "h-10 w-10 rounded-xl",
  lg: "h-12 w-12 rounded-2xl",
};

const ICON_FALLBACK_CLASSES: Record<LogoSize, string> = {
  xs: "h-3.5 w-3.5",
  sm: "h-4 w-4",
  md: "h-5 w-5",
  lg: "h-6 w-6",
};

/**
 * Renders square mobile-app-style emblem icons (without wide text banners)
 * so every bank is instantly recognizable even at small avatar sizes.
 */
function BankAppIconSvg({ preset }: { preset: BankPreset }) {
  switch (preset.id) {
    case "federal":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="fed-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0055B8" />
              <stop offset="100%" stopColor="#00357A" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="14" fill="url(#fed-bg)" />
          {/* FedMobile bold F / swoosh & gold underline */}
          <path
            d="M21 17h23l-2.5 7.5H28.5v5.5h11l-2.2 7H28.5v9.5H20L21 17Z"
            fill="#FFFFFF"
          />
          <rect x="18" y="49" width="28" height="4.5" rx="2.2" fill="#FF9C00" />
        </svg>
      );

    case "canara":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#FFFFFF" />
          {/* Canara ai1 interlocking blue & yellow-gold triangles emblem */}
          <polygon
            points="35,13 51,42 25,42"
            fill="none"
            stroke="#0095DA"
            strokeWidth="5.2"
            strokeLinejoin="round"
          />
          <polygon
            points="12,35 37,26 24,50"
            fill="none"
            stroke="#FDB813"
            strokeWidth="5.2"
            strokeLinejoin="round"
          />
          <path
            d="M31.5 23.5 25 42h9"
            fill="none"
            stroke="#0095DA"
            strokeWidth="5.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "sbi":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#FFFFFF" />
          {/* Iconic SBI keyhole disc */}
          <circle cx="32" cy="32" r="22" fill="#00A9E0" />
          <circle cx="32" cy="27" r="6" fill="#FFFFFF" />
          <rect x="29.3" y="30" width="5.4" height="24" fill="#FFFFFF" />
        </svg>
      );

    case "sib":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#9F1D2C" />
          {/* SIB Mirror+ curved wing emblem */}
          <path
            d="M21 14c12 1.5 23 9 25 17-10 0-19-2-27-5 4-4.5 5-8 2-12Z"
            fill="#FFFFFF"
          />
          <path
            d="M19 30c9 3 18 4.5 27 4.5-2.5 8.5-13 15.5-25 17.5 3-4.5 2-9-2-13.5 0 0 3.5-4.5 0-8.5Z"
            fill="#FFFFFF"
            fillOpacity="0.88"
          />
        </svg>
      );

    case "hdfc":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#004C8F" />
          {/* Classic HDFC corner frame & center square */}
          <rect x="13" y="13" width="38" height="38" rx="2" fill="#ED232A" />
          <rect x="21.5" y="21.5" width="21" height="21" fill="#FFFFFF" />
          <rect x="29.5" y="13" width="5" height="38" fill="#FFFFFF" />
          <rect x="13" y="29.5" width="38" height="5" fill="#FFFFFF" />
          <rect x="25.5" y="25.5" width="13" height="13" fill="#004C8F" />
        </svg>
      );

    case "icici":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="icici-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F37E20" />
              <stop offset="100%" stopColor="#B02A24" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="14" fill="url(#icici-bg)" />
          {/* iMobile oval & 'i' glyph */}
          <ellipse
            cx="32"
            cy="32"
            rx="18"
            ry="22"
            transform="rotate(20 32 32)"
            fill="#9E2A2B"
            stroke="#FFB26B"
            strokeWidth="2.5"
          />
          <circle cx="35.5" cy="19.5" r="3.8" fill="#FFFFFF" />
          <path
            d="M27.5 29.5h8l-3.8 18h-6.5l3.2-13h-3.8l2.9-5Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case "axis":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#FFFFFF" />
          {/* Axis folded burgundy A ribbon */}
          <polygon points="32,12 13,50 24,50 37.5,23" fill="#97144D" />
          <polygon points="32,33 41,50 51,50 42,33" fill="#AE275F" />
        </svg>
      );

    case "kerala-bank":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="kb-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#8B1E24" />
              <stop offset="100%" stopColor="#5C0D12" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="14" fill="url(#kb-bg)" />
          {/* KB diamond arch + symbolic district dots */}
          <circle cx="22" cy="17" r="2.2" fill="#FBBF24" />
          <circle cx="28.5" cy="14" r="2.2" fill="#FBBF24" />
          <circle cx="35.5" cy="14" r="2.2" fill="#FBBF24" />
          <circle cx="42" cy="17" r="2.2" fill="#FBBF24" />
          <circle cx="17" cy="23" r="2.2" fill="#FB923C" />
          <circle cx="47" cy="23" r="2.2" fill="#FB923C" />
          <polygon points="32,21 46,35 32,49 18,35" fill="#F59E0B" />
          <polygon points="32,27 40,35 32,43 24,35" fill="#7F1D1D" />
        </svg>
      );

    case "kgb":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#15803D" />
          {/* Kerala Gramin Bank golden leaves emblem */}
          <path
            d="M32 49V20M32 20c-8 0-14 6-14 14 8 0 14-6 14-14Zm0 0c8 0 14 6 14 14-8 0-14-6-14-14Z"
            fill="#FACC15"
            stroke="#FEF08A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="16" r="3.5" fill="#FFFFFF" />
        </svg>
      );

    case "csb":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#00529B" />
          {/* CSB Mobile orange/white geometric C ring */}
          <path
            d="M44 21a16 16 0 1 0 0 22"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <circle cx="43" cy="32" r="5" fill="#F36F21" />
        </svg>
      );

    case "dhanlaxmi":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#0F4C5C" />
          {/* Dhanlaxmi lotus/diamond petals */}
          <path d="M32 13 43 32 32 51 21 32Z" fill="#F4A261" />
          <path
            d="M15 32c5-6 12-8 17-8-3 5-3 11 0 16-5 0-12-2-17-8Zm34 0c-5-6-12-8-17-8 3 5 3 11 0 16 5 0 12-2 17-8Z"
            fill="#FFFFFF"
            fillOpacity="0.9"
          />
        </svg>
      );

    case "esaf":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#1D4ED8" />
          {/* ESAF radiant orange arc & soaring wing */}
          <path
            d="M16 42c6-13 18-20 33-20-7 8-12 14-14 23H16Z"
            fill="#F97316"
          />
          <circle cx="42" cy="18" r="5" fill="#FDE047" />
        </svg>
      );

    case "union":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#FFFFFF" />
          {/* Union Bank Vyom interlocking U & ribbon */}
          <path
            d="M18 16v18a14 14 0 0 0 28 0V16"
            fill="none"
            stroke="#D71920"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <path
            d="M25 18v14a7 7 0 0 0 14 0V18"
            fill="none"
            stroke="#003B73"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
        </svg>
      );

    case "bob":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#F26522" />
          {/* bob World white Baroda Sun B glyph */}
          <path
            d="M20 16h14c7 0 12 4 12 10 0 3.8-2.2 6.8-5.5 8 4 1.3 6.5 4.7 6.5 9 0 6.5-5 11-13 11H20V16Z"
            fill="#FFFFFF"
          />
          <path
            d="M27 23v9h6.5c3 0 5-1.8 5-4.5S36.5 23 33.5 23H27Zm0 15v9h7.5c3.5 0 5.5-1.8 5.5-4.5S38 38 34.5 38H27Z"
            fill="#F26522"
          />
        </svg>
      );

    case "kotak":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#003366" />
          {/* Kotak infinity loop & red vertical bar */}
          <path
            d="M23 23c-5.5 0-9.5 4-9.5 9s4 9 9.5 9c7.5 0 10.5-18 18-18 5.5 0 9.5 4 9.5 9s-4 9-9.5 9c-7.5 0-10.5-18-18-18Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="5.2"
          />
          <rect x="29.5" y="14" width="5" height="36" rx="2" fill="#E31837" />
        </svg>
      );

    case "indian-bank":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#1E3A8A" />
          {/* Golden flame / lotus mark */}
          <path
            d="M32 13c7 9 11 17 11 24a11 11 0 1 1-22 0c0-7 4-15 11-24Z"
            fill="#F59E0B"
          />
          <path
            d="M32 25c3.5 5 5.5 9.5 5.5 13a5.5 5.5 0 1 1-11 0c0-3.5 2-8 5.5-13Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case "iob":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#004B87" />
          <circle
            cx="32"
            cy="32"
            r="17"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="4.5"
          />
          <circle cx="32" cy="32" r="8" fill="#FFFFFF" />
          <path
            d="M15 41c9-4 25-4 34 0"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </svg>
      );

    case "pnb":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#9F1239" />
          <path
            d="M32 13 46 23l-5 19H23l-5-19 14-10Z"
            fill="none"
            stroke="#FBBF24"
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="30" r="6" fill="#FFFFFF" />
        </svg>
      );

    case "idfc":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#9E1C37" />
          <rect
            x="16"
            y="16"
            width="32"
            height="32"
            rx="6"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="4"
          />
          <path d="M25 40V24h14v4.5h-9v2.8h7.5V35.5H30V40h-5Z" fill="#FFFFFF" />
        </svg>
      );

    case "indusind":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#881337" />
          <path
            d="M21 44c0-13 5-22 11-28 6 6 11 15 11 28"
            fill="none"
            stroke="#F59E0B"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <circle cx="32" cy="39" r="5" fill="#FFFFFF" />
        </svg>
      );

    case "boi":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#0369A1" />
          <polygon
            points="32,14 37,26 50,27 40,35 43,48 32,41 21,48 24,35 14,27 27,26"
            fill="#FB923C"
          />
          <circle cx="32" cy="33" r="5.5" fill="#FFFFFF" />
        </svg>
      );

    case "yes":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#1D4ED8" />
          <path
            d="M18 20l14 14 14-14"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M32 34v15"
            stroke="#EF4444"
            strokeWidth="6"
            strokeLinecap="round"
          />
        </svg>
      );

    case "rbl":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#1E3A8A" />
          <polygon points="18,46 32,16 46,46" fill="#DC2626" />
          <polygon points="25,46 32,29 39,46" fill="#FFFFFF" />
        </svg>
      );

    case "amex":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#006FCF" />
          <rect
            x="10"
            y="10"
            width="44"
            height="44"
            rx="8"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.4"
            strokeWidth="2"
          />
          <text
            x="32"
            y="36"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="14"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
            letterSpacing="0.5"
          >
            AMEX
          </text>
        </svg>
      );

    case "onecard":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="one-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#27272A" />
              <stop offset="100%" stopColor="#09090B" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="14" fill="url(#one-bg)" />
          <path d="M27 22l7-5v30h-6V24l-4 3-3-5h6Z" fill="#FFFFFF" />
          <circle cx="43" cy="21" r="4" fill="#A855F7" />
        </svg>
      );

    case "upi-wallet":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#FFFFFF" />
          {/* Official UPI inspired orange & green dual chevrons */}
          <polygon points="20,16 36,32 20,48 26,32" fill="#F37021" />
          <polygon points="31,16 47,32 31,48 37,32" fill="#008B45" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill={preset.bgHex} />
          <text
            x="32"
            y="37"
            textAnchor="middle"
            fill={preset.fgHex}
            fontSize="16"
            fontWeight="800"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            {preset.shortName.slice(0, 4)}
          </text>
        </svg>
      );
  }
}

export function BankLogo({
  logoKey,
  hint,
  kind = "bank",
  size = "md",
  className,
}: {
  logoKey?: string | null;
  hint?: string | null;
  kind?: "bank" | "card";
  size?: LogoSize;
  className?: string;
}) {
  const preset = resolveBankPreset(logoKey, hint);

  if (!preset) {
    return (
      <div
        className={cn(
          "flex shrink-0 items-center justify-center",
          SIZE_CLASSES[size],
          kind === "card"
            ? "bg-brand-500/15 text-brand-400"
            : "bg-cyan-500/15 text-cyan-400",
          className
        )}
      >
        {kind === "card" ? (
          <CardIcon className={ICON_FALLBACK_CLASSES[size]} />
        ) : (
          <Building2 className={ICON_FALLBACK_CLASSES[size]} />
        )}
      </div>
    );
  }

  return (
    <div
      title={preset.name}
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden shadow-sm ring-1 ring-black/10 dark:ring-white/15",
        SIZE_CLASSES[size],
        className
      )}
    >
      <BankAppIconSvg preset={preset} />
    </div>
  );
}

export function BankLogoPicker({
  value,
  onChange,
  bankHint,
  kind = "bank",
}: {
  value: string;
  onChange: (logoKey: string, bankName?: string) => void;
  bankHint?: string;
  kind?: "bank" | "card";
}) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const searchRef = React.useRef<HTMLInputElement>(null);

  const resolved = resolveBankPreset(value, bankHint);
  const isAutoMatched = !value && Boolean(resolved);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return BANK_PRESETS;
    return BANK_PRESETS.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.shortName.toLowerCase().includes(q) ||
        b.aliases.some((a) => a.includes(q))
    );
  }, [search]);

  const keralaList = React.useMemo(
    () => filtered.filter((b) => b.keralaPopular),
    [filtered]
  );
  const otherList = React.useMemo(
    () => filtered.filter((b) => !b.keralaPopular),
    [filtered]
  );

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const openPicker = () => {
    setSearch("");
    setOpen(true);
    requestAnimationFrame(() => searchRef.current?.focus());
  };

  const renderIconGrid = (items: BankPreset[]) => (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {items.map((preset) => {
        const selected = (value || resolved?.id) === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              onChange(preset.id, preset.name);
              setOpen(false);
            }}
            className={cn(
              "group relative flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition-all active:scale-95",
              selected
                ? "border-brand-500/50 bg-brand-500/15 ring-1 ring-brand-500/30"
                : "border-border/60 bg-background/45 hover:border-foreground/20 hover:bg-accent/70"
            )}
          >
            {selected && (
              <span className="absolute right-1.5 top-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-brand-500 text-white shadow-sm">
                <Check className="h-2.5 w-2.5" />
              </span>
            )}
            <BankLogo logoKey={preset.id} size="lg" className="shadow-md" />
            <div className="w-full min-w-0">
              <span className="block truncate text-[11px] font-semibold text-foreground">
                {preset.shortName}
              </span>
              <span className="block truncate text-[10px] text-muted-foreground">
                {preset.name}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="relative w-full">
      <button
        type="button"
        onClick={openPicker}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-2xl border border-input bg-background/50 px-2.5 py-1.5 text-left text-sm shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          open && "ring-2 ring-ring"
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <BankLogo logoKey={value} hint={bankHint} kind={kind} size="xs" />
          <span className="truncate text-foreground">
            {resolved ? resolved.name : "Tap to choose icon..."}
          </span>
          {isAutoMatched && (
            <span className="hidden rounded-full bg-brand-500/15 px-1.5 py-0.5 text-[10px] font-medium text-brand-400 sm:inline">
              Auto
            </span>
          )}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150",
            open && "rotate-180 text-foreground"
          )}
        />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Choose bank logo"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-0 pt-[env(safe-area-inset-top)] backdrop-blur-sm sm:items-center sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="sheet flex max-h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)] w-full flex-col rounded-t-[28px] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-4 shadow-2xl sm:max-h-[85dvh] sm:max-w-lg sm:rounded-[28px] sm:p-5 sm:pb-5"
            >
              <div
                aria-hidden="true"
                className="mx-auto mb-3 h-1 w-10 rounded-full bg-border sm:hidden"
              />

              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold tracking-tight text-foreground">
                    Choose Bank App Icon
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Tap an icon to match your bank or card
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close bank picker"
                  className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-3 flex items-center gap-2 border-b border-border/60 pb-3">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    ref={searchRef}
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search Federal, Canara, SBI, SIB, HDFC..."
                    className="flex h-9 w-full rounded-xl border border-input bg-background/70 pl-9 pr-3 text-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onChange("");
                    setOpen(false);
                  }}
                  title="Auto-detect from bank name"
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-border/70 bg-background/50 px-3 text-xs font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground"
                >
                  <Sparkles className="h-3.5 w-3.5 text-brand-400" /> Auto
                </button>
              </div>

              <div className="app-scroll flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1">
                {keralaList.length > 0 && (
                  <div className="space-y-2">
                    <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Kerala &amp; Popular Banks
                    </p>
                    {renderIconGrid(keralaList)}
                  </div>
                )}

                {otherList.length > 0 && (
                  <div className="space-y-2 border-t border-border/60 pt-3">
                    <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Other Banks &amp; Wallets
                    </p>
                    {renderIconGrid(otherList)}
                  </div>
                )}

                {filtered.length === 0 && (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    No matching bank icons — tap &ldquo;Auto&rdquo; to use the
                    default icon.
                  </p>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
