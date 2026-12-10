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
import { CardNetworkLogo, resolveCardNetwork } from "../ui/card-network-logo";
import {
  ActionPanel,
  HeroAmount,
  HeroLabel,
  useCommonActions,
} from "../ui/page-hero";
import { Skeleton } from "../ui/primitives";
import { useOptionSwitchSkeleton } from "../ui/use-option-skeleton";

const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || "INR";

export function BalanceHero({
  spendable,
  creditAvailable,
  cashFlow,
}: {
  spendable: number;
  creditAvailable: number;
  cashFlow: number;
}) {
  const views = [
    { key: "spendable", label: "Total balance", value: spendable },
    { key: "credit", label: "Credit available", value: creditAvailable },
    { key: "flow", label: "Net cash flow", value: cashFlow },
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
                className="inline-flex items-center gap-1 text-[15px] font-medium"
              >
                {CURRENCY}
                <ChevronDown className="h-4 w-4" />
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

export function CardActions({ card }: { card?: CreditCard }) {
  const { income, expense, transfer, more } = useCommonActions();

  return (
    <section>
      {/* Card peeking out from behind the action panel */}
      <Link
        href="/cards"
        className="relative mx-[11px] flex h-[54px] items-start justify-between gap-3 overflow-hidden rounded-t-2xl px-3 pt-3 text-sm font-medium text-white"
        style={{
          background:
            "radial-gradient(80% 160% at 30% 0%, #a84552 0%, transparent 70%), linear-gradient(90deg, #6d202c, #2a0b10)",
        }}
      >
        <span className="flex min-w-0 items-center gap-1">
          <span className="truncate">{card ? "My card" : "Add card"}</span>
          <ChevronRight className="h-4 w-4 shrink-0 opacity-60" />
        </span>
        <span className="shrink-0 whitespace-nowrap tracking-wide tabular-nums">
          {card
            ? card.last4
              ? `•••• ${card.last4}`
              : card.issuer
            : "•••• 0000"}
        </span>
        {card ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <CardNetworkLogo
              network={resolveCardNetwork(
                card.card_network,
                card.card_name,
                card.issuer
              )}
              size="sm"
            />
            <BankLogo
              logoKey={card.logo_key}
              hint={`${card.issuer} ${card.card_name}`}
              kind="card"
              size="xs"
            />
          </div>
        ) : (
          <Plus className="h-5 w-5 opacity-70" />
        )}
      </Link>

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
