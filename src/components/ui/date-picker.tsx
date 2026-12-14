"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { cn, formatDate, todayISO } from "@/lib/utils";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function parseIsoParts(
  value: string
): { year: number; month: number; day: number } | null {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function toIso(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function yesterdayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toIso(d.getFullYear(), d.getMonth(), d.getDate());
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Select date",
  required = false,
  allowClear = false,
  className,
}: {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  required?: boolean;
  allowClear?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"days" | "months" | "years">("days");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
    isMobile: boolean;
  } | null>(null);

  const initialParts = useMemo(() => {
    const p = parseIsoParts(value);
    if (p) return p;
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
    };
  }, [value]);

  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);

  const computeCoords = () => {
    const el = triggerRef.current;
    if (!el) return null;
    const isMobile = window.innerWidth < 640;
    if (isMobile) {
      return {
        left: 0,
        maxHeight: Math.floor(window.innerHeight * 0.85),
        isMobile: true,
      };
    }
    const rect = el.getBoundingClientRect();
    const popW = Math.min(304, window.innerWidth - 16);
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const openUp = spaceBelow < 340 && spaceAbove > spaceBelow;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - popW - 8));
    const maxHeight = Math.max(
      240,
      Math.min(410, openUp ? spaceAbove : spaceBelow)
    );
    if (openUp) {
      return {
        left,
        bottom: window.innerHeight - rect.top + 6,
        maxHeight,
        isMobile: false,
      };
    }
    return {
      left,
      top: rect.bottom + 6,
      maxHeight,
      isMobile: false,
    };
  };

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const next = computeCoords();
      if (next) setCoords(next);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (
        popoverRef.current &&
        e.target instanceof Node &&
        popoverRef.current.contains(e.target)
      ) {
        return;
      }
      updatePosition();
    };

    document.addEventListener("keydown", onKey, true);
    document.addEventListener("mousedown", onClickOutside);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("mousedown", onClickOutside);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  const today = todayISO();
  const yesterday = yesterdayISO();

  const years = useMemo(() => {
    const start = Math.floor(viewYear / 12) * 12;
    return Array.from({ length: 12 }, (_, i) => start + i);
  }, [viewYear]);

  const cells = useMemo(() => {
    const firstDow = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrev = new Date(viewYear, viewMonth, 0).getDate();

    const grid: { iso: string; day: number; inMonth: boolean }[] = [];

    for (let i = firstDow - 1; i >= 0; i--) {
      const prevMonth = viewMonth === 0 ? 11 : viewMonth - 1;
      const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
      const day = daysInPrev - i;
      grid.push({ iso: toIso(prevYear, prevMonth, day), day, inMonth: false });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      grid.push({ iso: toIso(viewYear, viewMonth, d), day: d, inMonth: true });
    }

    let nextDay = 1;
    while (grid.length < 42) {
      const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
      const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
      grid.push({
        iso: toIso(nextYear, nextMonth, nextDay),
        day: nextDay,
        inMonth: false,
      });
      nextDay++;
    }

    return grid;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    if (mode === "years") {
      setViewYear((y) => y + delta * 12);
      return;
    }
    if (mode === "months") {
      setViewYear((y) => y + delta);
      return;
    }
    const next = viewMonth + delta;
    if (next < 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else if (next > 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth(next);
    }
  };

  const openPicker = () => {
    if (!open) {
      setViewYear(initialParts.year);
      setViewMonth(initialParts.month);
      setMode("days");
      setCoords(computeCoords());
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  const pickDate = (iso: string) => {
    onChange(iso);
    setOpen(false);
  };

  return (
    <div className={cn("relative w-full", className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={openPicker}
        data-required={required || undefined}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-2xl border border-input bg-background/50 px-3 text-left text-sm shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          open && "ring-2 ring-ring",
          !value && "text-muted-foreground"
        )}
      >
        <span className="flex items-center gap-2 min-w-0">
          <CalendarIcon className="h-4 w-4 shrink-0 text-brand-500" />
          <span className="truncate">
            {value ? formatDate(value) : placeholder}
          </span>
        </span>
        {allowClear && value && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear date"
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
              setOpen(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.stopPropagation();
                onChange("");
                setOpen(false);
              }
            }}
            className="rounded-md p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </span>
        )}
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            {coords.isMobile && (
              <div
                className="fixed inset-0 z-[9998] bg-black/55 backdrop-blur-sm"
                onClick={() => setOpen(false)}
              />
            )}
            <div
              ref={popoverRef}
              style={
                coords.isMobile
                  ? {
                      position: "fixed",
                      left: 0,
                      right: 0,
                      bottom: 0,
                      maxHeight: `${coords.maxHeight}px`,
                      zIndex: 9999,
                    }
                  : {
                      position: "fixed",
                      left: `${coords.left}px`,
                      top:
                        coords.top !== undefined
                          ? `${coords.top}px`
                          : undefined,
                      bottom:
                        coords.bottom !== undefined
                          ? `${coords.bottom}px`
                          : undefined,
                      width: "min(304px, calc(100vw - 16px))",
                      maxHeight: `${coords.maxHeight}px`,
                      zIndex: 9999,
                    }
              }
              className={cn(
                "app-scroll overflow-y-auto overscroll-contain border border-border bg-card shadow-2xl",
                coords.isMobile
                  ? "rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
                  : "rounded-2xl p-3.5"
              )}
            >
              {coords.isMobile && (
                <div className="mb-3 flex items-center justify-between border-b border-border pb-2.5">
                  <span className="text-sm font-semibold text-foreground">
                    Select Date
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent"
                    aria-label="Close calendar"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Header controls */}
              <div className="mb-3 flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-xl border border-border bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground"
                  aria-label="Previous"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setMode((m) => (m === "months" ? "days" : "months"))
                    }
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs font-semibold transition hover:bg-accent",
                      mode === "months" && "bg-brand-500/15 text-brand-500"
                    )}
                  >
                    {MONTHS[viewMonth]}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMode((m) => (m === "years" ? "days" : "years"))
                    }
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition hover:bg-accent",
                      mode === "years" && "bg-brand-500/15 text-brand-500"
                    )}
                  >
                    {viewYear}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  className="flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-xl border border-border bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground"
                  aria-label="Next"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {mode === "months" && (
                <div className="grid grid-cols-3 gap-1.5 py-2">
                  {SHORT_MONTHS.map((m, idx) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setViewMonth(idx);
                        setMode("days");
                      }}
                      className={cn(
                        "rounded-xl py-2.5 text-xs font-medium transition-colors",
                        idx === viewMonth
                          ? "bg-brand-600 text-white shadow-sm"
                          : "hover:bg-accent text-foreground"
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}

              {mode === "years" && (
                <div className="grid grid-cols-3 gap-1.5 py-2">
                  {years.map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => {
                        setViewYear(y);
                        setMode("months");
                      }}
                      className={cn(
                        "rounded-xl py-2.5 text-xs font-medium tabular-nums transition-colors",
                        y === viewYear
                          ? "bg-brand-600 text-white shadow-sm"
                          : "hover:bg-accent text-foreground"
                      )}
                    >
                      {y}
                    </button>
                  ))}
                </div>
              )}

              {mode === "days" && (
                <>
                  <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-muted-foreground">
                    {WEEKDAYS.map((w) => (
                      <div key={w} className="py-1">
                        {w}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-xs">
                    {cells.map((cell) => {
                      const isSelected = cell.iso === value;
                      const isToday = cell.iso === today;
                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          onClick={() => pickDate(cell.iso)}
                          className={cn(
                            "flex h-10 sm:h-9 w-full items-center justify-center rounded-xl text-xs font-medium tabular-nums transition-colors",
                            !cell.inMonth && "text-muted-foreground/40",
                            cell.inMonth &&
                              !isSelected &&
                              "text-foreground hover:bg-accent",
                            isToday &&
                              !isSelected &&
                              "ring-1 ring-brand-500/60 text-brand-600 dark:text-brand-400",
                            isSelected &&
                              "bg-brand-600 text-white shadow-sm shadow-brand-600/30 hover:bg-brand-500"
                          )}
                        >
                          {cell.day}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {/* Quick actions */}
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => pickDate(today)}
                    className={cn(
                      "rounded-lg px-2.5 py-1.5 text-xs font-medium transition",
                      value === today
                        ? "bg-brand-500/15 text-brand-600 dark:text-brand-400"
                        : "text-brand-600 hover:bg-brand-500/10 dark:text-brand-400"
                    )}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => pickDate(yesterday)}
                    className={cn(
                      "rounded-lg px-2.5 py-1.5 text-xs font-medium transition",
                      value === yesterday
                        ? "bg-brand-500/15 text-brand-600 dark:text-brand-400"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground"
                    )}
                  >
                    Yesterday
                  </button>
                </div>
                {allowClear ? (
                  <button
                    type="button"
                    onClick={() => pickDate("")}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    Clear
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    Close
                  </button>
                )}
              </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
