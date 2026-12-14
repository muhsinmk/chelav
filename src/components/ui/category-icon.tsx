"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRightLeft,
  Banknote,
  Briefcase,
  Car,
  Check,
  ChevronDown,
  Coffee,
  CreditCard,
  Dumbbell,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  Landmark,
  Laptop,
  PawPrint,
  PiggyBank,
  Plane,
  Receipt,
  Repeat,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import {
  CATEGORY_ICON_OPTIONS,
  getDefaultCategoryIconKey,
  resolveCategoryIconKey,
} from "@/lib/category-icons";
import { cn } from "@/lib/utils";
import type { CategoryMasterType, TransactionType } from "@/types/finance";
import { useShell } from "../shell-context";
import { Input } from "./primitives";

function CategoryIconGlyph({
  iconKey,
  className,
  strokeWidth = 1.75,
}: {
  iconKey: string;
  className?: string;
  strokeWidth?: number;
}) {
  switch (iconKey) {
    case "utensils":
      return <Utensils className={className} strokeWidth={strokeWidth} />;
    case "shopping-basket":
      return <ShoppingBasket className={className} strokeWidth={strokeWidth} />;
    case "zap":
      return <Zap className={className} strokeWidth={strokeWidth} />;
    case "shopping-bag":
      return <ShoppingBag className={className} strokeWidth={strokeWidth} />;
    case "car":
      return <Car className={className} strokeWidth={strokeWidth} />;
    case "heart-pulse":
      return <HeartPulse className={className} strokeWidth={strokeWidth} />;
    case "film":
      return <Film className={className} strokeWidth={strokeWidth} />;
    case "graduation-cap":
      return <GraduationCap className={className} strokeWidth={strokeWidth} />;
    case "landmark":
      return <Landmark className={className} strokeWidth={strokeWidth} />;
    case "repeat":
      return <Repeat className={className} strokeWidth={strokeWidth} />;
    case "house":
      return <House className={className} strokeWidth={strokeWidth} />;
    case "banknote":
      return <Banknote className={className} strokeWidth={strokeWidth} />;
    case "laptop":
      return <Laptop className={className} strokeWidth={strokeWidth} />;
    case "trending-up":
      return <TrendingUp className={className} strokeWidth={strokeWidth} />;
    case "sparkles":
      return <Sparkles className={className} strokeWidth={strokeWidth} />;
    case "briefcase":
      return <Briefcase className={className} strokeWidth={strokeWidth} />;
    case "wallet":
      return <Wallet className={className} strokeWidth={strokeWidth} />;
    case "arrow-right-left":
      return <ArrowRightLeft className={className} strokeWidth={strokeWidth} />;
    case "credit-card":
      return <CreditCard className={className} strokeWidth={strokeWidth} />;
    case "piggy-bank":
      return <PiggyBank className={className} strokeWidth={strokeWidth} />;
    case "coffee":
      return <Coffee className={className} strokeWidth={strokeWidth} />;
    case "plane":
      return <Plane className={className} strokeWidth={strokeWidth} />;
    case "gift":
      return <Gift className={className} strokeWidth={strokeWidth} />;
    case "dumbbell":
      return <Dumbbell className={className} strokeWidth={strokeWidth} />;
    case "paw-print":
      return <PawPrint className={className} strokeWidth={strokeWidth} />;
    case "smartphone":
      return <Smartphone className={className} strokeWidth={strokeWidth} />;
    case "wrench":
      return <Wrench className={className} strokeWidth={strokeWidth} />;
    case "shield-check":
      return <ShieldCheck className={className} strokeWidth={strokeWidth} />;
    case "receipt":
      return <Receipt className={className} strokeWidth={strokeWidth} />;
    case "tag":
    default:
      return <Tag className={className} strokeWidth={strokeWidth} />;
  }
}

export function CategoryIcon({
  categoryName,
  iconKey,
  group,
  className,
  strokeWidth = 1.75,
}: {
  categoryName: string;
  iconKey?: string;
  group?: CategoryMasterType | TransactionType;
  className?: string;
  strokeWidth?: number;
}) {
  const { categories } = useShell();
  const resolvedKey = resolveCategoryIconKey(categoryName, {
    categories,
    explicitIconKey: iconKey,
    group,
  });
  return (
    <CategoryIconGlyph
      iconKey={resolvedKey}
      className={className}
      strokeWidth={strokeWidth}
    />
  );
}

export function CategoryIconPicker({
  value,
  onChange,
  compact = false,
}: {
  value: string;
  onChange: (key: string) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const currentKey = value || getDefaultCategoryIconKey("");
  const currentOption =
    CATEGORY_ICON_OPTIONS.find((opt) => opt.key === currentKey) ??
    CATEGORY_ICON_OPTIONS[CATEGORY_ICON_OPTIONS.length - 1];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return CATEGORY_ICON_OPTIONS;
    return CATEGORY_ICON_OPTIONS.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) || opt.key.toLowerCase().includes(q)
    );
  }, [search]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  const openModal = () => {
    setSearch("");
    setOpen(true);
    requestAnimationFrame(() =>
      searchRef.current?.focus({ preventScroll: true })
    );
  };

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={openModal}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Choose category icon (selected: ${currentOption.label})`}
        title={`Icon: ${currentOption.label}`}
        className={cn(
          "inline-flex items-center justify-center gap-1 rounded-xl border border-input bg-background/70 text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          compact ? "h-10 px-2.5" : "h-10 px-3"
        )}
      >
        <CategoryIconGlyph
          iconKey={currentOption.key}
          className="h-4 w-4 text-brand-400"
        />
        <ChevronDown className="h-3 w-3 text-muted-foreground" />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Select Category Icon"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[75] flex items-end justify-center bg-black/70 p-0 pt-[env(safe-area-inset-top)] backdrop-blur-sm sm:items-center sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="sheet nav-view-enter flex max-h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)] w-full flex-col rounded-t-[28px] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-4 shadow-2xl sm:max-h-[85dvh] sm:max-w-lg sm:rounded-[28px] sm:p-5 sm:pb-5"
            >
              <div
                aria-hidden="true"
                className="mx-auto mb-3 h-1 w-10 rounded-full bg-border sm:hidden"
              />

              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold tracking-tight text-foreground">
                    Choose Category Icon
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Tap an icon to match this category
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close icon picker"
                  className="rounded-full p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="relative mb-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={searchRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search icons (e.g. Food, Travel, Bills)..."
                  className="h-9 pl-8 text-xs"
                />
              </div>

              <div className="app-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
                {filtered.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    No icons matching &ldquo;{search}&rdquo;
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {filtered.map((opt) => {
                      const active = opt.key === currentKey;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            onChange(opt.key);
                            setOpen(false);
                          }}
                          className={cn(
                            "group relative flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition-all active:scale-95",
                            active
                              ? "border-brand-500/50 bg-brand-500/15 text-foreground ring-1 ring-brand-500/30"
                              : "border-border/60 bg-background/45 text-muted-foreground hover:border-foreground/20 hover:bg-accent/70 hover:text-foreground"
                          )}
                        >
                          {active && (
                            <span className="absolute right-1.5 top-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-brand-500 text-white shadow-sm">
                              <Check className="h-2.5 w-2.5" />
                            </span>
                          )}
                          <span
                            className={cn(
                              "flex h-9 w-9 items-center justify-center rounded-xl",
                              active
                                ? "bg-brand-500/20 text-brand-400"
                                : "bg-foreground/[0.06] text-foreground/80 group-hover:text-foreground"
                            )}
                          >
                            <CategoryIconGlyph
                              iconKey={opt.key}
                              className="h-4.5 w-4.5"
                            />
                          </span>
                          <span className="w-full truncate text-[11px] font-medium">
                            {opt.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
