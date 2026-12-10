"use client";

import { useState } from "react";
import {
  ArrowRightLeft,
  Banknote,
  Briefcase,
  Car,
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
  const currentKey = value || getDefaultCategoryIconKey("");
  const currentOption =
    CATEGORY_ICON_OPTIONS.find((opt) => opt.key === currentKey) ??
    CATEGORY_ICON_OPTIONS[CATEGORY_ICON_OPTIONS.length - 1];

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Choose category icon (selected: ${currentOption.label})`}
        title={`Icon: ${currentOption.label}`}
        className={cn(
          "inline-flex items-center justify-center gap-1 rounded-xl border border-input bg-background/70 text-foreground transition-colors hover:bg-accent",
          compact ? "h-10 px-2.5" : "h-10 px-3"
        )}
      >
        <CategoryIconGlyph
          iconKey={currentOption.key}
          className="h-4 w-4 text-brand-400"
        />
        <ChevronDown className="h-3 w-3 text-muted-foreground" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="sheet app-scroll absolute left-0 top-11 z-40 max-h-60 w-64 overflow-y-auto rounded-2xl p-2.5 shadow-2xl">
            <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Select Category Icon
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {CATEGORY_ICON_OPTIONS.map((opt) => {
                const active = opt.key === currentKey;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    title={opt.label}
                    aria-label={opt.label}
                    onClick={() => {
                      onChange(opt.key);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex h-9 w-full items-center justify-center rounded-xl border transition-all",
                      active
                        ? "btn-red border-transparent"
                        : "border-border/60 bg-background/50 text-muted-foreground hover:bg-accent hover:text-foreground"
                    )}
                  >
                    <CategoryIconGlyph iconKey={opt.key} className="h-4 w-4" />
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
