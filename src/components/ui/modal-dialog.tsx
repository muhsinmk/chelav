"use client";

import { useEffect, useId, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};
let openModalCount = 0;

const SIZE_CLASSES: Record<"sm" | "md" | "lg" | "xl", string> = {
  sm: "sm:max-w-md",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl lg:max-w-3xl",
  xl: "sm:max-w-3xl lg:max-w-5xl",
};

export function ModalDialog({
  open,
  onClose,
  title,
  eyebrow,
  subtitle,
  size = "lg",
  disabled = false,
  zIndexClass = "z-50",
  headerExtra,
  noBodyPadding = false,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  subtitle?: string;
  size?: "sm" | "md" | "lg" | "xl";
  disabled?: boolean;
  zIndexClass?: string;
  headerExtra?: React.ReactNode;
  noBodyPadding?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const titleId = useId();
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    if (!open || !isClient) return;

    openModalCount += 1;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !disabled) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0) {
        document.body.style.overflow = prevOverflow;
      }
    };
  }, [open, isClient, disabled, onClose]);

  if (!open || !isClient) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={() => {
        if (!disabled) onClose();
      }}
      className={cn(
        "modal-backdrop-in fixed inset-0 flex items-end justify-center bg-black/75 p-0 pt-[env(safe-area-inset-top)] backdrop-blur-md sm:items-center sm:p-6",
        zIndexClass
      )}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "modal-panel-in sheet relative flex max-h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)] w-full flex-col overflow-hidden rounded-t-[28px] border border-border/90 shadow-[0_28px_90px_-16px_rgba(0,0,0,0.6)] ring-1 ring-black/5 dark:border-white/15 dark:shadow-[0_32px_100px_-12px_rgba(0,0,0,0.92)] dark:ring-white/10 sm:max-h-[90dvh] sm:rounded-[28px]",
          SIZE_CLASSES[size],
          className
        )}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 hidden h-px bg-gradient-to-r from-transparent via-brand-500/70 to-transparent sm:block"
        />
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-foreground/20 sm:hidden"
        />

        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/70 px-5 pb-3.5 pt-3.5 sm:px-6 sm:pt-4">
          <div className="min-w-0">
            {eyebrow && (
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-400">
                {eyebrow}
              </p>
            )}
            <h2
              id={titleId}
              className="truncate text-base font-bold tracking-tight text-foreground sm:text-lg"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerExtra}
            <button
              type="button"
              aria-label="Close dialog"
              disabled={disabled}
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border/70 bg-secondary/60 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-45"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col",
            noBodyPadding
              ? "overflow-hidden"
              : "app-scroll overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-6"
          )}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
