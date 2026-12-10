"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Gift,
  Plus,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { CreditCard } from "@/types/finance";
import { BankLogo } from "../ui/bank-logo";
import { CurrencyAmount } from "../ui/currency";
import {
  ActionPanel,
  HeroAmount,
  HeroLabel,
  useCommonActions,
} from "../ui/page-hero";
import { Skeleton } from "../ui/primitives";
import { useOptionSwitchSkeleton } from "../ui/use-option-skeleton";

export function BalanceHero({
  spendable,
  creditAvailable,
  cashFlow,
  periodLabel,
}: {
  spendable: number;
  creditAvailable: number;
  cashFlow: number;
  periodLabel?: string;
}) {
  const views = [
    { key: "spendable", label: "Total Balance", value: spendable },
    { key: "credit", label: "Credit available", value: creditAvailable },
    {
      key: "flow",
      label: periodLabel ? `Net cash flow · ${periodLabel}` : "Net cash flow",
      value: cashFlow,
    },
  ];
  const [viewKey, setViewKey] = useState("spendable");
  const [menuOpen, setMenuOpen] = useState(false);
  const { isSwitching, triggerSwitch } = useOptionSwitchSkeleton(150);
  const view = views.find((v) => v.key === viewKey) ?? views[0];

  return (
    <section data-tour="balance-hero" className="pt-3 text-center">
      <HeroLabel>{view.label}</HeroLabel>

      {isSwitching ? (
        <div className="mt-1.5 flex justify-center">
          <Skeleton className="h-11 w-48 rounded-2xl sm:h-12 sm:w-56" />
        </div>
      ) : (
        <HeroAmount
          value={view.value}
          suffix={
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-label="Choose which balance to show"
                title="Switch balance view"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border/60 bg-foreground/[0.06] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <ChevronDown
                  className={cn(
                    "h-4 w-4 transition-transform duration-150",
                    menuOpen && "rotate-180"
                  )}
                />
              </button>
              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setMenuOpen(false)}
                  />
                  <div className="sheet absolute right-0 top-9 z-30 w-48 max-w-[calc(100vw-2rem)] rounded-2xl p-1.5 text-left">
                    {views.map((v) => (
                      <button
                        key={v.key}
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          if (v.key !== viewKey) {
                            triggerSwitch(() => setViewKey(v.key));
                          }
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium hover:bg-accent"
                      >
                        {v.label}
                        {v.key === view.key && (
                          <Check className="h-3.5 w-3.5 text-brand-400" />
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          }
        />
      )}
    </section>
  );
}

export function CardActions({
  card,
  cards,
}: {
  card?: CreditCard;
  cards?: CreditCard[];
}) {
  const { income, expense, transfer, more } = useCommonActions();
  const cardList = cards && cards.length > 0 ? cards : card ? [card] : [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const activeCard =
    cardList.find((c) => c.id === selectedId) ?? cardList[0] ?? undefined;
  const hasMultiple = cardList.length > 1;
  const stackedCards = cardList.slice(0, 3);

  const renderRoundBadge = (c: CreditCard, highlighted = false) => {
    return (
      <span
        key={c.id}
        className={cn(
          "inline-flex rounded-full transition-transform",
          highlighted && "ring-2 ring-white/80"
        )}
      >
        <BankLogo
          logoKey={c.logo_key}
          hint={`${c.issuer} ${c.card_name}`}
          kind="card"
          size="xs"
          className="h-5 w-5 rounded-full bg-white/95 p-0.5 ring-1 ring-black/10"
        />
      </span>
    );
  };

  return (
    <section className="relative">
      {/* Card(s) peeking out from behind the action panel */}
      <div
        className="relative mx-[11px] flex h-[54px] items-start justify-between gap-2 overflow-hidden rounded-t-2xl px-3 pt-3 text-sm font-medium text-white"
        style={{
          background:
            "radial-gradient(80% 160% at 30% 0%, #a84552 0%, transparent 70%), linear-gradient(90deg, #6d202c, #2a0b10)",
        }}
      >
        <Link
          href="/cards"
          className="flex min-w-0 shrink items-center gap-1.5 hover:opacity-90"
        >
          <span className="truncate">
            {cardList.length === 0
              ? "Add card"
              : hasMultiple
                ? "My cards"
                : "My card"}
          </span>
          {hasMultiple && (
            <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white tabular-nums">
              {cardList.length}
            </span>
          )}
          <ChevronRight className="h-4 w-4 shrink-0 opacity-60" />
        </Link>

        {activeCard ? (
          hasMultiple ? (
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              aria-expanded={pickerOpen}
              aria-label="Switch credit card"
              className="flex min-w-0 items-center gap-2 rounded-full bg-white/10 py-0.5 pl-2.5 pr-1.5 transition-colors hover:bg-white/20"
            >
              <span className="max-w-[115px] truncate text-xs font-medium text-white/95 sm:max-w-[140px]">
                {activeCard.last4
                  ? `•••• ${activeCard.last4}`
                  : activeCard.card_name || activeCard.issuer}
              </span>
              <span className="flex items-center -space-x-1.5">
                {stackedCards.map((c) =>
                  renderRoundBadge(c, c.id === activeCard.id)
                )}
              </span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 shrink-0 opacity-75 transition-transform duration-150",
                  pickerOpen && "rotate-180"
                )}
              />
            </button>
          ) : (
            <Link
              href="/cards"
              className="flex min-w-0 shrink items-center gap-2 hover:opacity-90"
            >
              <span className="truncate whitespace-nowrap text-xs font-medium tracking-wide text-white/90 tabular-nums sm:text-sm">
                {activeCard.last4
                  ? `•••• ${activeCard.last4}`
                  : activeCard.issuer || activeCard.card_name}
              </span>
              {renderRoundBadge(activeCard)}
            </Link>
          )
        ) : (
          <Link
            href="/cards"
            className="flex shrink-0 items-center gap-1.5 hover:opacity-90"
          >
            <span className="whitespace-nowrap text-xs tracking-wide text-white/80 tabular-nums">
              •••• 0000
            </span>
            <Plus className="h-4 w-4 opacity-70" />
          </Link>
        )}
      </div>

      {pickerOpen && hasMultiple && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setPickerOpen(false)}
          />
          <div className="sheet absolute right-3 top-11 z-40 w-[min(19rem,calc(100vw-2rem))] rounded-2xl p-2 text-left">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Your Cards ({cardList.length})
              </span>
              <Link
                href="/cards"
                onClick={() => setPickerOpen(false)}
                className="text-[11px] font-semibold text-brand-400 hover:underline"
              >
                Manage all
              </Link>
            </div>
            <div className="app-scroll max-h-60 space-y-1 overflow-y-auto pt-1">
              {cardList.map((c) => {
                const selected = c.id === activeCard?.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(c.id);
                      setPickerOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors",
                      selected ? "bg-brand-500/15" : "hover:bg-accent"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {renderRoundBadge(c, selected)}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {c.card_name}
                        </p>
                        <p className="truncate text-[10px] text-muted-foreground">
                          {c.issuer}
                          {c.last4 ? ` ··${c.last4}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <CurrencyAmount
                        value={c.available_balance}
                        className="block text-xs font-semibold text-emerald-500"
                      />
                      <span className="block text-[10px] text-muted-foreground">
                        avail
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      <div data-tour="quick-actions">
        <ActionPanel
          className="relative -mt-3 bg-card shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.6)] dark:bg-transparent"
          actions={[
            { ...income, primary: true },
            { ...expense, icon: Plus },
            transfer,
            more,
          ]}
        />
      </div>
    </section>
  );
}

const PROMO_ICONS = {
  gift: Gift,
  alert: AlertTriangle,
  calendar: CalendarClock,
  chart: BarChart3,
  wallet: Wallet,
};

export interface PromoSlide {
  id: string;
  icon: keyof typeof PROMO_ICONS;
  title: string;
  subtitle: string;
  href: string;
}

export function PromoCarousel({ slides }: { slides: PromoSlide[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  return (
    <section aria-label="Highlights">
      <div
        ref={ref}
        onScroll={() => {
          const el = ref.current;
          if (el) setIndex(Math.round(el.scrollLeft / (el.clientWidth + 12)));
        }}
        className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto"
      >
        {slides.map((s) => {
          const Icon = PROMO_ICONS[s.icon];
          return (
            <Link
              key={s.id}
              href={s.href}
              className="glass-wine flex min-h-[90px] w-full shrink-0 snap-center items-center gap-3.5 rounded-[20px] px-4 py-3"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-foreground/10 text-brand-400">
                <Icon className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold leading-snug">
                  {s.title}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {s.subtitle}
                </span>
              </span>
            </Link>
          );
        })}
      </div>
      <div className="mt-2 flex justify-center gap-2">
        {slides.map((s, i) => (
          <button
            key={s.id}
            type="button"
            aria-label={`Show highlight ${i + 1}`}
            onClick={() =>
              ref.current?.scrollTo({
                left: i * (ref.current.clientWidth + 12),
                behavior: "smooth",
              })
            }
            className={cn(
              "h-1 rounded-full transition-all",
              i === index ? "w-6 bg-foreground" : "w-1 bg-foreground/30"
            )}
          />
        ))}
      </div>
    </section>
  );
}
