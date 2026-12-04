"use client";

import { useState } from "react";
import { BarChart3, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Totals, upcoming bills and charts. Collapsed on phones so Home stays clean,
 * always open in the desktop side column.
 */
export function InsightsPanel({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="glass mx-auto flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium lg:hidden"
      >
        <BarChart3 className="h-4 w-4 text-brand-400" />
        {open ? "Hide insights" : "Show insights"}
        <ChevronDown
          className={cn("h-4 w-4 transition-transform", open && "rotate-180")}
        />
      </button>
      <div className={cn("mt-4 space-y-4 lg:mt-0 lg:block", !open && "hidden")}>
        {children}
      </div>
    </div>
  );
}
