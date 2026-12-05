"use client";

import { useEffect } from "react";
import { Check, X } from "lucide-react";
import { formatDate } from "@/lib/utils";
import type { TransactionType } from "@/types/finance";
import { LogoMark } from "./ui/logo";

export interface SavedSummary {
  type: TransactionType;
  amount: number;
  category: string;
  date: string;
}

const SIGN: Record<TransactionType, string> = {
  INCOME: "+",
  EXPENSE: "−",
  RENT: "−",
  TRANSFER: "",
};

export function TransactionSuccess({
  summary,
  onClose,
}: {
  summary: SavedSummary;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const amount = new Intl.NumberFormat(
    process.env.NEXT_PUBLIC_LOCALE || "en-IN",
    { maximumFractionDigits: 2 }
  ).format(summary.amount);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Transaction saved"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-md"
    >
      <div
        className="app-scroll relative flex h-full w-full flex-col justify-between overflow-y-auto pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.25rem))] text-white sm:h-auto sm:min-h-[480px] sm:max-h-[90dvh] sm:max-w-md sm:rounded-[32px] sm:border sm:border-white/15 sm:p-6"
        style={{
          background:
            "linear-gradient(180deg, #43161b 0%, #8f1a1d 22%, #d81f1f 42%, #8c1c21 58%, #46202a 76%, #231a23 100%)",
        }}
      >
        <div className="flex w-full items-center justify-between">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/35">
            <Check className="h-4 w-4" />
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/35 bg-black/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="my-auto py-8 text-center">
          <p className="max-w-full break-all px-2 text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">
            {SIGN[summary.type]}
            {amount}
          </p>
          <p className="mt-3 text-sm font-medium">{summary.category}</p>
          <p className="mt-1 text-xs text-white/60">
            Saved · {formatDate(summary.date)}
          </p>
        </div>

        <div className="flex flex-col items-center gap-4 pb-2">
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="rounded-lg border border-rose-300/60 bg-black/10 px-8 py-2 text-xs font-semibold tracking-wide text-rose-100"
          >
            Done
          </button>
          <div className="flex w-full justify-end">
            <LogoMark className="h-7 w-7 opacity-80" />
          </div>
        </div>
      </div>
    </div>
  );
}
