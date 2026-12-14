"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, type LucideIcon, X } from "lucide-react";
import { Button, Input } from "./primitives";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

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
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    if (!open || !isClient) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isPending) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, isClient, isPending, onCancel]);

  if (!open || !isClient) return null;

  const keywordMatched =
    !requireKeyword || typed.trim().toUpperCase() === requireKeyword;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="modal-backdrop-in fixed inset-0 z-[80] flex items-end justify-center bg-black/75 p-0 backdrop-blur-md sm:items-center sm:p-4"
    >
      <div
        className="fixed inset-0"
        onClick={() => {
          if (!isPending) onCancel();
        }}
      />
      <div className="modal-panel-in sheet relative z-10 w-full max-w-md rounded-t-[28px] border border-border/90 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_28px_90px_-16px_rgba(0,0,0,0.65)] ring-1 ring-black/5 dark:border-white/15 dark:shadow-[0_32px_100px_-12px_rgba(0,0,0,0.92)] dark:ring-white/10 sm:rounded-[28px] sm:p-6">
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
    </div>,
    document.body
  );
}
