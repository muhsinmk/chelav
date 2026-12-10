"use client";

import { createContext, useContext } from "react";
import type { CategoryItem, TransactionType } from "@/types/finance";

export interface ShellActions {
  openQuickAdd: (type?: TransactionType) => void;
  openMenu: () => void;
  openTour: () => void;
  categories: CategoryItem[];
}

export const ShellContext = createContext<ShellActions | null>(null);

export function useShell(): ShellActions {
  const ctx = useContext(ShellContext);
  if (!ctx) throw new Error("useShell must be used inside <AppShell>");
  return ctx;
}
