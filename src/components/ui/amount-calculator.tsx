"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Calculator, Check, Delete, X } from "lucide-react";
import {
  evaluateAmountExpression,
  formatEvaluatedAmount,
  isMathExpression,
} from "@/lib/math-eval";
import { cn, formatCurrency } from "@/lib/utils";
import { CurrencySymbol } from "./currency";

const KEYPAD_ROWS: Array<
  Array<{ label: string; token: string; kind: "num" | "op" | "fn" | "eq" }>
> = [
  [
    { label: "C", token: "CLEAR", kind: "fn" },
    { label: "⌫", token: "BACK", kind: "fn" },
    { label: "%", token: "%", kind: "op" },
    { label: "÷", token: "÷", kind: "op" },
  ],
  [
    { label: "7", token: "7", kind: "num" },
    { label: "8", token: "8", kind: "num" },
    { label: "9", token: "9", kind: "num" },
    { label: "×", token: "×", kind: "op" },
  ],
  [
    { label: "4", token: "4", kind: "num" },
    { label: "5", token: "5", kind: "num" },
    { label: "6", token: "6", kind: "num" },
    { label: "−", token: "−", kind: "op" },
  ],
  [
    { label: "1", token: "1", kind: "num" },
    { label: "2", token: "2", kind: "num" },
    { label: "3", token: "3", kind: "num" },
    { label: "+", token: "+", kind: "op" },
  ],
  [
    { label: "00", token: "00", kind: "num" },
    { label: "0", token: "0", kind: "num" },
    { label: ".", token: ".", kind: "num" },
    { label: "=", token: "EQUALS", kind: "eq" },
  ],
];

const BINARY_OPS = new Set(["+", "-", "*", "/", "×", "÷", "−"]);

function applyTokenToExpression(current: string, token: string): string {
  if (token === "CLEAR") return "";
  if (token === "BACK") return current.slice(0, -1);
  if (token === "EQUALS") {
    const evaluated = evaluateAmountExpression(current);
    return evaluated === null ? current : formatEvaluatedAmount(evaluated);
  }

  if (BINARY_OPS.has(token)) {
    if (!current) {
      return token === "−" || token === "-" ? "-" : current;
    }
    const last = current.slice(-1);
    if (BINARY_OPS.has(last)) {
      return current.slice(0, -1) + token;
    }
  }

  if (token === ".") {
    const parts = current.split(/[+\-*/×÷−()%]/);
    const currentNum = parts[parts.length - 1] ?? "";
    if (currentNum.includes(".")) return current;
    if (!currentNum) return `${current}0.`;
  }

  return `${current}${token}`;
}

export function AmountInputWithCalculator({
  value,
  onChange,
  required = false,
  placeholder = "0.00",
}: {
  value: string;
  onChange: (nextValue: string) => void;
  required?: boolean;
  placeholder?: string;
}) {
  const [calcOpen, setCalcOpen] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);

  const hasExpression = isMathExpression(value);
  const previewValue = hasExpression ? evaluateAmountExpression(value) : null;
  const draftEvaluated = evaluateAmountExpression(draft);

  const applyInlineEvaluated = (): boolean => {
    const evaluated = evaluateAmountExpression(value);
    if (evaluated === null) return false;
    onChange(formatEvaluatedAmount(evaluated));
    return true;
  };

  const openWindow = () => {
    inputRef.current?.blur();
    setDraft(value);
    setCalcOpen(true);
  };

  const applyAndClose = React.useCallback(() => {
    const evaluated = evaluateAmountExpression(draft);
    if (evaluated !== null) {
      onChange(formatEvaluatedAmount(evaluated));
    } else if (!draft.trim()) {
      onChange("");
    }
    setCalcOpen(false);
  }, [draft, onChange]);

  React.useEffect(() => {
    if (!calcOpen) return;

    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setCalcOpen(false);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        applyAndClose();
        return;
      }
      if (e.key === "=") {
        e.preventDefault();
        setDraft((prev) => applyTokenToExpression(prev, "EQUALS"));
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        setDraft((prev) => applyTokenToExpression(prev, "BACK"));
        return;
      }
      if (e.key === "Delete") {
        e.preventDefault();
        setDraft("");
        return;
      }

      const keyMap: Record<string, string> = {
        "*": "×",
        "/": "÷",
        "-": "−",
      };
      if (/^[0-9.%+()]$/.test(e.key) || keyMap[e.key]) {
        e.preventDefault();
        setDraft((prev) =>
          applyTokenToExpression(prev, keyMap[e.key] ?? e.key)
        );
      }
    };

    window.addEventListener("keydown", handleWindowKeyDown, true);
    return () =>
      window.removeEventListener("keydown", handleWindowKeyDown, true);
  }, [calcOpen, applyAndClose]);

  const modalWindow =
    calcOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Amount Calculator"
            onClick={() => setCalcOpen(false)}
            className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-0 pt-[env(safe-area-inset-top)] backdrop-blur-sm sm:items-center sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="sheet max-h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)] w-full overflow-y-auto rounded-t-[28px] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-4 shadow-2xl sm:max-w-sm sm:rounded-[28px] sm:p-5 sm:pb-5"
            >
              <div
                aria-hidden="true"
                className="mx-auto mb-3 h-1 w-10 rounded-full bg-border sm:hidden"
              />

              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-brand-500/15 text-brand-400">
                    <Calculator className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold tracking-tight text-foreground">
                      Calculator
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Add multiple amounts &amp; apply total
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCalcOpen(false)}
                  aria-label="Close calculator"
                  className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Calculator Display Screen */}
              <div className="mb-3.5 rounded-2xl border border-border/70 bg-background/60 px-4 py-3 text-right">
                <p className="min-h-[20px] break-all text-xs font-medium tracking-wide text-muted-foreground tabular-nums">
                  {draft || "0"}
                </p>
                <p className="mt-1 truncate text-2xl font-bold tracking-tight text-foreground tabular-nums sm:text-3xl">
                  {draftEvaluated !== null
                    ? formatCurrency(draftEvaluated)
                    : draft
                      ? "—"
                      : formatCurrency(0)}
                </p>
              </div>

              {/* Mobile-Friendly Keypad */}
              <div className="grid grid-cols-4 gap-2">
                {KEYPAD_ROWS.flat().map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() =>
                      setDraft((prev) =>
                        applyTokenToExpression(prev, btn.token)
                      )
                    }
                    aria-label={
                      btn.token === "CLEAR"
                        ? "Clear amount"
                        : btn.token === "BACK"
                          ? "Backspace"
                          : btn.token === "EQUALS"
                            ? "Calculate"
                            : btn.label
                    }
                    className={cn(
                      "flex h-12 items-center justify-center rounded-2xl text-base font-semibold tabular-nums transition active:scale-95 sm:h-11 sm:text-sm",
                      btn.kind === "num" &&
                        "border border-border/60 bg-background/65 text-foreground hover:bg-accent",
                      btn.kind === "op" &&
                        "border border-brand-500/25 bg-brand-500/12 text-brand-500 hover:bg-brand-500/20 dark:text-brand-300",
                      btn.kind === "fn" &&
                        "border border-border/60 bg-muted/80 text-muted-foreground hover:bg-accent hover:text-foreground",
                      btn.kind === "eq" && "btn-red"
                    )}
                  >
                    {btn.token === "BACK" ? (
                      <Delete className="h-4 w-4" />
                    ) : (
                      btn.label
                    )}
                  </button>
                ))}
              </div>

              <div className="mt-3.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCalcOpen(false)}
                  className="h-11 rounded-full border border-border/70 bg-background/50 px-4 text-xs font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={applyAndClose}
                  className="btn-red flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold tabular-nums"
                >
                  <Check className="h-4 w-4" />
                  {draftEvaluated !== null
                    ? `Apply ${formatCurrency(draftEvaluated)}`
                    : "Done"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div className="flex h-11 w-full items-center gap-1.5 rounded-2xl border border-input bg-background/50 pl-3 pr-1.5 shadow-sm transition-colors focus-within:outline-none focus-within:ring-2 focus-within:ring-ring">
        <CurrencySymbol className="select-none pr-1 text-sm font-medium text-muted-foreground" />
        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            const sanitized = e.target.value.replace(
              /[^0-9+\-*/×÷−.%() ]/g,
              ""
            );
            onChange(sanitized);
          }}
          onKeyDown={(e) => {
            if (e.key === "=" || (e.key === "Enter" && hasExpression)) {
              e.preventDefault();
              applyInlineEvaluated();
            }
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-base font-semibold tabular-nums text-foreground placeholder:text-muted-foreground focus:outline-none"
          required={required}
        />

        {previewValue !== null && (
          <button
            type="button"
            onClick={applyInlineEvaluated}
            title="Apply calculated total"
            className="shrink-0 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-600 transition hover:bg-emerald-500/25 dark:text-emerald-300"
          >
            = {formatEvaluatedAmount(previewValue)}
          </button>
        )}

        <button
          type="button"
          onClick={openWindow}
          aria-expanded={calcOpen}
          aria-haspopup="dialog"
          aria-label="Open amount calculator"
          title="Open calculator window"
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors",
            calcOpen
              ? "btn-red"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          )}
        >
          <Calculator className="h-4 w-4" />
        </button>
      </div>

      {modalWindow}
    </>
  );
}
