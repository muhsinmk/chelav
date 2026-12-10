"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, Wifi, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { useOnlineStatus } from "../pwa-register";

export function isOfflineNow(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function getActionErrorMessage(err: unknown, fallback: string): string {
  if (isOfflineNow()) {
    return "You appear to be offline. Reconnect to the internet and try again.";
  }
  if (err instanceof Error) {
    const msg = err.message || "";
    if (/failed to fetch|networkerror|load failed|fetch/i.test(msg)) {
      return "Network request could not be completed. Check your connection and try again.";
    }
    return msg || fallback;
  }
  return fallback;
}

function ActiveSaveProgress({
  label,
  slowLabel,
}: {
  label: string;
  slowLabel: string;
}) {
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), 1800);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="nav-view-enter space-y-1.5"
    >
      <div className="h-1 w-full overflow-hidden rounded-full bg-brand-500/15">
        <div
          className={cn(
            "save-progress-bar h-full w-2/5 rounded-full transition-colors duration-300",
            isSlow ? "bg-amber-500" : "bg-brand-500"
          )}
        />
      </div>
      <div
        className={cn(
          "flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors duration-300",
          isSlow
            ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
            : "border-brand-500/25 bg-brand-500/10 text-foreground"
        )}
      >
        {isSlow ? (
          <Wifi className="h-3.5 w-3.5 shrink-0 animate-pulse" />
        ) : (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-brand-500" />
        )}
        <span>{isSlow ? slowLabel : label}</span>
      </div>
    </div>
  );
}

export function SaveStatusNotice({
  isPending,
  label = "Saving...",
  slowLabel = "Slow connection detected — still saving safely. Please keep this page open.",
  error,
  showOfflineHint = true,
  className,
}: {
  isPending: boolean;
  label?: string;
  slowLabel?: string;
  error?: string | null;
  showOfflineHint?: boolean;
  className?: string;
}) {
  const online = useOnlineStatus();

  if (!isPending && !error && !(showOfflineHint && !online)) {
    return null;
  }

  return (
    <div className={cn("space-y-2", className)}>
      {isPending && <ActiveSaveProgress label={label} slowLabel={slowLabel} />}

      {!isPending && showOfflineHint && !online && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>You are offline — reconnect before saving changes.</span>
        </div>
      )}

      {!isPending && error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
