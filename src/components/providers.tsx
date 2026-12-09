"use client";

import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { BiometricLockGuard } from "./biometric-lock";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider refetchOnWindowFocus={false}>
      <ThemeProvider
        attribute="class"
        defaultTheme="dark"
        storageKey="chelav-theme"
        enableSystem
      >
        <BiometricLockGuard>{children}</BiometricLockGuard>
      </ThemeProvider>
    </SessionProvider>
  );
}
