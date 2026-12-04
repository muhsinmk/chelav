"use client";

import Image from "next/image";
import * as React from "react";
import { createPortal } from "react-dom";
import {
  Building2,
  Check,
  ChevronDown,
  CreditCard as CardIcon,
  Search,
  Sparkles,
} from "lucide-react";
import {
  BANK_PRESETS,
  resolveBankPreset,
  type BankPreset,
} from "@/lib/bank-logos";
import { cn } from "@/lib/utils";

type LogoSize = "xs" | "sm" | "md" | "lg";

const SIZE_CLASSES: Record<LogoSize, string> = {
  xs: "h-5 w-8 rounded px-0.5",
  sm: "h-7 w-10 rounded-lg p-0.5",
  md: "h-9 w-12 rounded-xl p-1",
  lg: "h-11 w-14 rounded-xl p-1",
};

const ICON_FALLBACK_CLASSES: Record<LogoSize, string> = {
  xs: "h-3 w-3",
  sm: "h-3.5 w-3.5",
  md: "h-4 w-4",
  lg: "h-5 w-5",
};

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
            ? "bg-indigo-500/12 text-indigo-500"
            : "bg-cyan-500/12 text-cyan-500",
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
        "flex shrink-0 items-center justify-center overflow-hidden bg-white shadow-sm ring-1 ring-black/10 dark:ring-white/15",
        SIZE_CLASSES[size],
        className
      )}
    >
      <Image
        src={`/bank-logos/${preset.id}.png`}
        alt={preset.name}
        width={64}
        height={40}
        unoptimized
        className="h-full w-full object-contain"
      />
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
  const [coords, setCoords] = React.useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);

  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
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

  const computeCoords = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const openUp = spaceBelow < 260 && spaceAbove > spaceBelow;
    const width = Math.min(Math.max(rect.width, 320), window.innerWidth - 16);
    const left = Math.max(
      8,
      Math.min(rect.left, window.innerWidth - width - 8)
    );
    const maxHeight = Math.max(
      190,
      Math.min(350, openUp ? spaceAbove : spaceBelow)
    );

    if (openUp) {
      return {
        left,
        width,
        bottom: window.innerHeight - rect.top + 6,
        maxHeight,
      };
    }
    return {
      left,
      width,
      top: rect.bottom + 6,
      maxHeight,
    };
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const next = computeCoords();
      if (next) setCoords(next);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (
        menuRef.current &&
        e.target instanceof Node &&
        menuRef.current.contains(e.target)
      ) {
        return;
      }
      updatePosition();
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", onScroll, true);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, computeCoords]);

  const toggleOpen = () => {
    if (!open) {
      setSearch("");
      setCoords(computeCoords());
      setOpen(true);
      requestAnimationFrame(() => searchRef.current?.focus());
    } else {
      setOpen(false);
    }
  };

  const renderPresetGrid = (items: BankPreset[]) => (
    <div className="grid grid-cols-2 gap-1.5">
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
              "flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition-colors",
              selected
                ? "border-indigo-500/40 bg-indigo-500/15 font-medium text-indigo-600 dark:text-indigo-300"
                : "border-transparent text-foreground hover:bg-accent/80"
            )}
          >
            <BankLogo logoKey={preset.id} size="xs" />
            <span className="min-w-0 flex-1 truncate">{preset.name}</span>
            {selected && <Check className="h-3 w-3 shrink-0 text-indigo-500" />}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="relative w-full">
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-input bg-background/80 px-2.5 py-1.5 text-left text-sm shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          open && "ring-2 ring-ring"
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <BankLogo logoKey={value} hint={bankHint} kind={kind} size="xs" />
          <span className="truncate text-foreground">
            {resolved ? resolved.name : "Choose bank logo..."}
          </span>
          {isAutoMatched && (
            <span className="hidden rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 dark:text-indigo-300 sm:inline">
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
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              top: coords.top !== undefined ? `${coords.top}px` : undefined,
              bottom:
                coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
              zIndex: 9999,
            }}
            className="rounded-xl border border-border bg-card p-2 shadow-2xl"
          >
            <div className="mb-2 flex items-center gap-1.5 border-b border-border/70 pb-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  ref={searchRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Federal, SIB, SBI, HDFC..."
                  className="flex h-8 w-full rounded-lg border border-input bg-background/90 pl-8 pr-2.5 text-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                title="Reset to auto-detect from bank name"
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border bg-muted/50 px-2 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <Sparkles className="h-3 w-3" /> Auto
              </button>
            </div>

            <div
              style={{ maxHeight: `${Math.max(130, coords.maxHeight - 62)}px` }}
              className="app-scroll space-y-2.5 overflow-y-auto overscroll-contain pr-0.5"
            >
              {keralaList.length > 0 && (
                <div className="space-y-1.5">
                  <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Kerala & Popular Banks
                  </p>
                  {renderPresetGrid(keralaList)}
                </div>
              )}

              {otherList.length > 0 && (
                <div className="space-y-1.5 border-t border-border/60 pt-2">
                  <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Other Banks & Wallets
                  </p>
                  {renderPresetGrid(otherList)}
                </div>
              )}

              {filtered.length === 0 && (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No matching bank logos — &ldquo;Auto&rdquo; uses default icon.
                </p>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
