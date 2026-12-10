"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  Plus,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useBiometricSecurity } from "./biometric-lock";
import { Button } from "./ui/primitives";

interface TourStep {
  id: string;
  title: string;
  badge: string;
  description: string;
  tip: string;
  icon: LucideIcon;
  target?: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "balance",
    title: "Your Balance & Privacy Lock",
    badge: "Step 1 · Overview",
    description:
      "Tap the dropdown button beside your balance to switch between Total balance, Credit available, and Net cash flow.",
    tip: "Tap the eye icon to hide amounts anytime. When App Lock is enabled, revealing balances requires biometric or password verification.",
    icon: Eye,
    target: "balance-hero",
  },
  {
    id: "quick-add",
    title: "Quick Add Transactions",
    badge: "Step 2 · Fast Logging",
    description:
      "Use + Add new or the action shortcuts to record Expenses, Income, Transfers, or Credit Card Rent with optional bank transfer for base rent.",
    tip: "Amount boxes support inline calculations like 450+120 and let you create custom categories with icons on the fly.",
    icon: Plus,
    target: "quick-actions",
  },
  {
    id: "navigation",
    title: "Quick Tabs & Full Menu",
    badge: "Step 3 · Navigation",
    description:
      "Switch quickly between Home, Card, Payments, and Assets on mobile—or open the menu drawer for Loans & EMIs, Budgets, Subscriptions, Rewards, and Category Master.",
    tip: "Payments shows your latest 15 entries with filters and a dedicated Payment History view for older records.",
    icon: Compass,
    target: "nav-menu",
  },
  {
    id: "reminders",
    title: "Due Alerts, EMIs & Reports",
    badge: "Step 4 · Tracking",
    description:
      "Check the bell icon for credit card bills due within 7 days, monitor ongoing or pre-paid EMIs under Loans & EMIs, and track category spending under Budgets.",
    tip: "In Reports, export clean PDF or CSV summaries anytime—with a confirmation step before every download or CSV import.",
    icon: Bell,
    target: "due-bell",
  },
  {
    id: "security",
    title: "App Lock & Replay Anytime",
    badge: "Step 5 · Security & Help",
    description:
      "Set up Fingerprint / Face ID or an App Password in Settings so Chelav locks immediately when your phone locks or goes idle.",
    tip: "Need a refresher later? Tap the App Tour (?) button in the menu or visit Settings to replay this guide anytime.",
    icon: ShieldCheck,
  },
];

function tourStorageKey(email: string) {
  return `chelav_tour_completed:${email.trim().toLowerCase()}`;
}

export function readTourCompleted(email: string): boolean {
  if (typeof window === "undefined" || !email) return true;
  try {
    return window.localStorage.getItem(tourStorageKey(email)) === "1";
  } catch {
    return true;
  }
}

export function writeTourCompleted(email: string) {
  if (typeof window === "undefined" || !email) return;
  try {
    window.localStorage.setItem(tourStorageKey(email), "1");
  } catch {
    // Ignore storage quota errors
  }
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
  viewportHeight: number;
}

export function AppTour({
  open,
  onOpenChange,
  stepIndex,
  onStepChange,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  stepIndex: number;
  onStepChange: (next: number) => void;
}) {
  const pathname = usePathname();
  const { userEmail, securityStatusLoaded, securityPromptOpen } =
    useBiometricSecurity();
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);

  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const isFirst = stepIndex <= 0;
  const isLast = stepIndex >= TOUR_STEPS.length - 1;
  const StepIcon = step.icon;

  // Launch interactive tour automatically on first sign-in after security check settles
  useEffect(() => {
    if (
      open ||
      !userEmail ||
      !securityStatusLoaded ||
      securityPromptOpen ||
      pathname !== "/" ||
      readTourCompleted(userEmail)
    ) {
      return;
    }

    const timer = setTimeout(() => {
      onStepChange(0);
      onOpenChange(true);
    }, 650);
    return () => clearTimeout(timer);
  }, [
    open,
    userEmail,
    securityStatusLoaded,
    securityPromptOpen,
    pathname,
    onOpenChange,
    onStepChange,
  ]);

  // Close & persist tour completion
  const finishTour = () => {
    if (userEmail) writeTourCompleted(userEmail);
    onOpenChange(false);
  };

  // Measure visible target element for spotlighting cleanly in RAF
  useEffect(() => {
    if (!open) return;

    let rafId = 0;
    const measure = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const targetName = step.target;
        if (!targetName) {
          setSpotlight(null);
          return;
        }
        const candidates = document.querySelectorAll<HTMLElement>(
          `[data-tour="${targetName}"]`
        );
        let found: DOMRect | null = null;
        for (const el of candidates) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            if (rect.top < 64 || rect.bottom > window.innerHeight - 72) {
              el.scrollIntoView({ behavior: "smooth", block: "center" });
            }
            found = rect;
            break;
          }
        }
        if (!found) {
          setSpotlight(null);
          return;
        }
        const pad = 8;
        setSpotlight({
          top: Math.max(8, found.top - pad),
          left: Math.max(8, found.left - pad),
          width: Math.min(window.innerWidth - 16, found.width + pad * 2),
          height: Math.min(window.innerHeight - 16, found.height + pad * 2),
          viewportHeight: window.innerHeight,
        });
      });
    };

    measure();
    const delayed = setTimeout(measure, 240);
    window.addEventListener("resize", measure, { passive: true });
    window.addEventListener("scroll", measure, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(delayed);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
    };
  }, [open, step.target, pathname]);

  // Keyboard shortcuts while tour is active
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (userEmail) writeTourCompleted(userEmail);
        onOpenChange(false);
      } else if (e.key === "ArrowRight") {
        if (stepIndex < TOUR_STEPS.length - 1) {
          onStepChange(stepIndex + 1);
        } else {
          if (userEmail) writeTourCompleted(userEmail);
          onOpenChange(false);
        }
      } else if (e.key === "ArrowLeft" && stepIndex > 0) {
        onStepChange(stepIndex - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, stepIndex, userEmail, onOpenChange, onStepChange]);

  if (!open) return null;

  const targetInTopHalf =
    spotlight !== null &&
    spotlight.top + spotlight.height / 2 < spotlight.viewportHeight * 0.5;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-tour-title"
      className={cn(
        "fixed inset-0 z-[85] flex justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]",
        spotlight
          ? targetInTopHalf
            ? "items-end sm:items-end"
            : "items-start pt-20 sm:items-center sm:pt-4"
          : "items-center"
      )}
    >
      {/* Dim backdrop (or cutout shadow around spotlight target) */}
      {spotlight ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-[22px] ring-2 ring-brand-500 ring-offset-2 ring-offset-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.72)] transition-all duration-300"
          style={{
            top: spotlight.top,
            left: spotlight.left,
            width: spotlight.width,
            height: spotlight.height,
          }}
        />
      ) : (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          onClick={finishTour}
        />
      )}

      {/* Click-blocker outside the card when spotlight cutout is active */}
      {spotlight && <div className="fixed inset-0" onClick={finishTour} />}

      <div
        key={step.id}
        className="sheet nav-view-enter relative z-10 w-full max-w-md rounded-[28px] p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-brand-500/20 bg-brand-500/15 text-brand-500 dark:text-brand-400">
              <StepIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1 rounded-full bg-secondary/80 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Sparkles className="h-2.5 w-2.5 text-brand-400" />
                <span>{step.badge}</span>
              </div>
              <h2
                id="app-tour-title"
                className="mt-1 text-base font-bold tracking-tight text-foreground"
              >
                {step.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={finishTour}
            aria-label="Close app tour"
            className="rounded-full p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-foreground/90 sm:text-sm">
          {step.description}
        </p>

        <div className="mt-3 rounded-2xl border border-border/70 bg-secondary/40 px-3.5 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
          {step.tip}
        </div>

        {/* Step progress dots */}
        <div className="mt-4 flex items-center justify-center gap-1.5">
          {TOUR_STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onStepChange(idx)}
              aria-label={`Go to step ${idx + 1}`}
              className={cn(
                "h-1.5 rounded-full transition-all duration-200",
                idx === stepIndex
                  ? "w-6 bg-brand-500"
                  : "w-1.5 bg-foreground/20 hover:bg-foreground/40"
              )}
            />
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/70 pt-3.5">
          <button
            type="button"
            onClick={finishTour}
            className="text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Skip tour
          </button>
          <div className="flex items-center gap-2">
            {!isFirst && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onStepChange(stepIndex - 1)}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (isLast) {
                  finishTour();
                } else {
                  onStepChange(stepIndex + 1);
                }
              }}
            >
              <span>{isLast ? "Finish Tour" : "Next"}</span>
              {!isLast && <ChevronRight className="h-3.5 w-3.5" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
