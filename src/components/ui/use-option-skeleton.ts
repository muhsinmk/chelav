"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Triggers a brief skeleton-loading state when switching client-side UI
 * options (tabs, period pills, filters, dropdown views) without triggering
 * React Compiler setState-in-effect warnings.
 */
export function useOptionSwitchSkeleton(delayMs = 180) {
  const [isSwitching, setIsSwitching] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const triggerSwitch = useCallback(
    (applyOption: () => void) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      setIsSwitching(true);
      applyOption();
      timerRef.current = setTimeout(() => {
        setIsSwitching(false);
        timerRef.current = null;
      }, delayMs);
    },
    [delayMs]
  );

  return { isSwitching, triggerSwitch };
}
