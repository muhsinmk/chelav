"use client";

import { useState } from "react";
import { BarChart3, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, Skeleton } from "../ui/primitives";
import { useOptionSwitchSkeleton } from "../ui/use-option-skeleton";

/**
 * Totals, upcoming bills and charts. Collapsed on phones so Home stays clean,
 * always open in the desktop side column.
 */
export function InsightsPanel({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { isSwitching, triggerSwitch } = useOptionSwitchSkeleton(150);

  return (
    <div className="min-w-0 lg:contents">
      <button
        type="button"
        onClick={() => {
          if (!open) {
            triggerSwitch(() => setOpen(true));
          } else {
            setOpen(false);
          }
        }}
        aria-expanded={open}
        className="glass mx-auto flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium lg:hidden"
      >
        <BarChart3 className="h-4 w-4 text-brand-400" />
        {open ? "Hide insights" : "Show insights"}
        <ChevronDown
          className={cn("h-4 w-4 transition-transform", open && "rotate-180")}
        />
      </button>
      <div
        className={cn("mt-4 space-y-4 lg:mt-0 lg:contents", !open && "hidden")}
      >
        {open && isSwitching ? (
          <div className="space-y-4 lg:hidden" aria-busy="true">
            <div className="grid grid-cols-2 gap-2.5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Card key={idx} className="p-3 space-y-2">
                  <Skeleton className="h-3.5 w-16" />
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className="h-3 w-28" />
                </Card>
              ))}
            </div>
            <Card className="rounded-[24px] p-4">
              <Skeleton className="h-44 w-full rounded-2xl" />
            </Card>
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
