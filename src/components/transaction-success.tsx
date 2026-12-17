"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Calendar,
  Check,
  Eye,
  FileText,
  Gift,
  Layers,
  Wallet,
  X,
} from "lucide-react";
import { formatPaymentModeLabel } from "@/lib/finance-logic";
import { formatRentPlatformLabel } from "@/lib/rent-platforms";
import { cn, formatCurrency, formatDate, todayISO } from "@/lib/utils";
import type { CreditCard, PaymentMode, TransactionType } from "@/types/finance";
import { RewardFormModal } from "./reward-form-modal";
import { BankLogo } from "./ui/bank-logo";
import { CategoryIcon } from "./ui/category-icon";
import { CurrencyAmount } from "./ui/currency";
import { LogoMark } from "./ui/logo";
import { PaymentModeIcon } from "./ui/payment-mode-icon";
import { RentPlatformLogo } from "./ui/rent-platform-logo";

export interface SavedSummary {
  transactionId?: string;
  type: TransactionType;
  amount: number;
  category: string;
  date: string;
  paymentMode: PaymentMode;
  accountId?: string;
  accountLabel?: string;
  accountLogoKey?: string;
  accountHint?: string;
  accountKind?: "card" | "bank";
  accountAvailableBalance?: number;
  toAccountLabel?: string;
  rentPlatform?: string;
  tags?: string;
  notes?: string;
  savedAt?: string;
  queued?: boolean;
}

const SIGN: Record<TransactionType, string> = {
  INCOME: "+",
  EXPENSE: "−",
  RENT: "−",
  TRANSFER: "",
};

const SUMMARY_ACTION_TEXT: Record<TransactionType, string> = {
  EXPENSE: "Expense recorded",
  INCOME: "Income received",
  RENT: "CC Rent recorded",
  TRANSFER: "Transfer completed",
};

export function TransactionSuccess({
  summary,
  creditCards = [],
  onClose,
  onAddAnother,
}: {
  summary: SavedSummary;
  creditCards?: CreditCard[];
  onClose: () => void;
  onAddAnother?: () => void;
}) {
  const [rewardModalOpen, setRewardModalOpen] = useState(false);
  const [rewardCount, setRewardCount] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !rewardModalOpen) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, rewardModalOpen]);

  const isToday = summary.date === todayISO();
  const formattedTime = summary.savedAt
    ? new Date(summary.savedAt).toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "";
  const dateDisplay = `${isToday ? "Today" : formatDate(summary.date)}${
    formattedTime ? `, ${formattedTime}` : ""
  }`;
  const noteOrTags = [summary.notes, summary.tags].filter(Boolean).join(" · ");
  const canAttachReward = !summary.queued;
  const preferRewardHighlight =
    summary.type === "EXPENSE" || summary.type === "RENT";

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Transaction saved"
        className="modal-backdrop-in fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-0 pt-[env(safe-area-inset-top)] backdrop-blur-md sm:items-center sm:p-5"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="modal-panel-in sheet app-scroll relative flex max-h-[calc(100dvh-env(safe-area-inset-top))] w-full flex-col justify-between overflow-y-auto rounded-t-[30px] border border-border/80 bg-card/95 pb-[max(1.25rem,env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pt-4 text-foreground shadow-[0_30px_90px_-14px_rgba(0,0,0,0.75)] sm:max-h-[90dvh] sm:max-w-[440px] sm:rounded-[30px] sm:p-6"
        >
          {/* Ambient radial glow */}
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b to-transparent opacity-80",
              summary.queued
                ? "from-amber-500/15 via-amber-500/5"
                : "from-emerald-500/18 via-brand-500/5"
            )}
          />

          {/* Top Bar */}
          <div className="relative flex w-full items-center justify-between gap-2">
            <div className="flex items-center gap-2 rounded-full border border-border/70 bg-background/60 px-2.5 py-1">
              <LogoMark className="h-5 w-5" />
              <span className="text-[11px] font-semibold tracking-tight text-foreground/90">
                Receipt
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {canAttachReward && (
                <button
                  type="button"
                  onClick={() => setRewardModalOpen(true)}
                  title="Add Cashback or Gift Card"
                  aria-label="Add Cashback or Gift Card"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border/70 bg-background/60 px-3 text-xs font-medium text-foreground/90 transition hover:border-emerald-500/45 hover:bg-emerald-500/10 hover:text-emerald-500"
                >
                  <Gift className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="hidden xs:inline">Reward</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close receipt"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-border/70 bg-background/60 text-muted-foreground transition hover:bg-accent hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Centered Success Hero */}
          <div className="relative py-5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 ring-8 ring-emerald-500/10">
              <span
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-full text-white shadow-lg",
                  summary.queued
                    ? "bg-amber-500 shadow-amber-500/30"
                    : "bg-emerald-500 shadow-emerald-500/30"
                )}
              >
                <Check className="h-5 w-5" strokeWidth={2.75} />
              </span>
            </div>
            <h2 className="mt-3 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {summary.queued ? "Saved Offline" : "Successful"}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              {SUMMARY_ACTION_TEXT[summary.type]} ·{" "}
              <span className="font-semibold text-foreground tabular-nums">
                <CurrencyAmount
                  value={summary.amount}
                  prefix={SIGN[summary.type]}
                  fixedDecimals
                />
              </span>
            </p>
          </div>

          {/* Structured Receipt Details Card */}
          <div className="relative rounded-[22px] border border-border/75 bg-background/60 px-4 py-1 divide-y divide-dashed divide-border/70">
            <div className="flex items-center justify-between gap-3 py-3 text-xs">
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <Layers className="h-3.5 w-3.5 shrink-0" />
                <span>Category</span>
              </span>
              <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-foreground">
                <CategoryIcon
                  categoryName={summary.category}
                  group={summary.type}
                  className="h-3.5 w-3.5 shrink-0 text-brand-400"
                />
                <span className="truncate">{summary.category}</span>
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 py-3 text-xs">
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <Wallet className="h-3.5 w-3.5 shrink-0" />
                <span>{summary.type === "INCOME" ? "To Account" : "From"}</span>
              </span>
              <div className="flex min-w-0 items-center gap-2 text-right">
                {summary.accountLogoKey || summary.accountHint ? (
                  <BankLogo
                    logoKey={summary.accountLogoKey}
                    hint={summary.accountHint}
                    kind={summary.accountKind || "bank"}
                    size="xs"
                    className="h-5 w-5 rounded-full"
                  />
                ) : (
                  <PaymentModeIcon mode={summary.paymentMode} size="xs" />
                )}
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground">
                    {summary.accountLabel ||
                      formatPaymentModeLabel(summary.paymentMode)}
                  </p>
                  {summary.accountAvailableBalance !== undefined && (
                    <p className="text-[10px] text-muted-foreground tabular-nums">
                      Avail:{" "}
                      <CurrencyAmount value={summary.accountAvailableBalance} />
                    </p>
                  )}
                </div>
              </div>
            </div>

            {summary.toAccountLabel && (
              <div className="flex items-center justify-between gap-3 py-3 text-xs">
                <span className="inline-flex items-center gap-2 text-muted-foreground">
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                  <span>Destination</span>
                </span>
                <span className="truncate font-semibold text-foreground">
                  {summary.toAccountLabel}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 py-3 text-xs">
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                <span>Date</span>
              </span>
              <div className="flex items-center gap-2">
                {summary.rentPlatform && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-card/80 px-2 py-0.5 text-[10px] font-medium text-foreground">
                    <RentPlatformLogo
                      platform={summary.rentPlatform}
                      size="xs"
                    />
                    {formatRentPlatformLabel(summary.rentPlatform)}
                  </span>
                )}
                <span className="font-semibold text-foreground tabular-nums">
                  {dateDisplay}
                </span>
              </div>
            </div>

            {noteOrTags && (
              <div className="flex items-center justify-between gap-3 py-3 text-xs">
                <span className="inline-flex shrink-0 items-center gap-2 text-muted-foreground">
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span>Note</span>
                </span>
                <span className="max-w-[65%] truncate rounded-lg border border-border/65 bg-foreground/[0.04] px-2.5 py-1 text-[11px] font-medium text-foreground">
                  {noteOrTags}
                </span>
              </div>
            )}
          </div>

          {/* Status Confirmation Strip */}
          <div
            className={cn(
              "relative mt-3 flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-medium",
              summary.queued
                ? "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300"
                : "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
            )}
          >
            <span
              className={cn(
                "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white",
                summary.queued ? "bg-amber-500" : "bg-emerald-500"
              )}
            >
              <Check className="h-3 w-3" strokeWidth={2.75} />
            </span>
            <span>
              {summary.queued
                ? "Saved locally — auto-syncs to Neon Postgres when online."
                : "Your transaction has been completed and saved."}
            </span>
          </div>

          {/* Action Buttons */}
          <div className="relative mt-4 space-y-2">
            {canAttachReward &&
              preferRewardHighlight &&
              (rewardCount > 0 ? (
                <div className="flex items-center justify-between gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5" />
                    {rewardCount} reward / gift card logged
                  </span>
                  <button
                    type="button"
                    onClick={() => setRewardModalOpen(true)}
                    className="font-semibold underline underline-offset-2"
                  >
                    Add another
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setRewardModalOpen(true)}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-4 text-xs font-semibold text-emerald-600 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                >
                  <Gift className="h-4 w-4" />
                  <span>Add Cashback or Gift Card</span>
                </button>
              ))}

            {onAddAnother ? (
              <button
                type="button"
                autoFocus
                onClick={onAddAnother}
                className="btn-red flex h-11 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold shadow-lg transition hover:brightness-110"
              >
                <span>Make another entry</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                autoFocus
                onClick={onClose}
                className="btn-red flex h-11 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold shadow-lg transition hover:brightness-110"
              >
                <span>Done</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/transactions"
                onClick={onClose}
                className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-border/80 bg-background/60 px-3 text-xs font-semibold text-foreground transition hover:bg-accent"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>View transactions</span>
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="flex h-10 items-center justify-center rounded-full border border-border/80 bg-background/60 px-3 text-xs font-semibold text-foreground transition hover:bg-accent"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>

      {rewardModalOpen && (
        <RewardFormModal
          open
          onClose={() => setRewardModalOpen(false)}
          creditCards={creditCards}
          prefill={{
            date: summary.date,
            rewardType: "CASHBACK",
            cardId:
              summary.paymentMode === "CREDIT_CARD"
                ? summary.accountId || ""
                : "",
            grossSpend: summary.amount,
            transactionId: summary.transactionId,
            transactionLabel: `${summary.date} · ${summary.category} (${formatCurrency(summary.amount)})`,
            notes: summary.notes || "",
          }}
          onSaved={() => setRewardCount((c) => c + 1)}
        />
      )}
    </>
  );
}
