"use client";

import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider
        attribute="class"
        defaultTheme="dark"
        storageKey="chelav-theme"
        enableSystem
      >
        {children}
      </ThemeProvider>
    </SessionProvider>
  );
}
