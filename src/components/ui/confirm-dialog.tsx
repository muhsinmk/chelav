"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, type LucideIcon, X } from "lucide-react";
import { Button, Input } from "./primitives";
import { cn } from "@/lib/utils";

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Delete",
  pendingLabel = "Deleting...",
  cancelLabel = "Cancel",
  requireKeyword,
  tone = "destructive",
  icon: Icon = AlertTriangle,
  isPending = false,
  error,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  pendingLabel?: string;
  cancelLabel?: string;
  requireKeyword?: string;
  tone?: "destructive" | "brand";
  icon?: LucideIcon;
  isPending?: boolean;
  error?: string | null;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  const [typed, setTyped] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isPending) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isPending, onCancel]);

  if (!open) return null;

  const keywordMatched =
    !requireKeyword || typed.trim().toUpperCase() === requireKeyword;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        className="fixed inset-0"
        onClick={() => {
          if (!isPending) onCancel();
        }}
      />
      <div className="sheet relative z-10 w-full max-w-md rounded-t-[28px] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:rounded-[28px] sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl",
                tone === "brand"
                  ? "bg-brand-500/15 text-brand-500 dark:text-brand-400"
                  : "bg-rose-500/15 text-rose-500"
              )}
            >
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="confirm-dialog-title"
                className="text-base font-semibold tracking-tight text-foreground"
              >
                {title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={onCancel}
            aria-label="Close confirmation"
            className="rounded-full p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>

        {requireKeyword && (
          <div className="mt-4 space-y-1.5">
            <label className="block text-xs font-medium text-muted-foreground">
              Type{" "}
              <span className="font-semibold text-foreground">
                {requireKeyword}
              </span>{" "}
              to confirm
            </label>
            <Input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={requireKeyword}
              disabled={isPending}
              autoFocus
            />
          </div>
        )}

        {error && (
          <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
            {error}
          </p>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending}
            onClick={onCancel}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={tone === "brand" ? "default" : "destructive"}
            size="sm"
            loading={isPending}
            disabled={isPending || !keywordMatched}
            onClick={() => void onConfirm()}
          >
            {isPending ? pendingLabel : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
