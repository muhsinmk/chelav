"use client";

import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { InstallAppButton, PwaRegistrar } from "@/components/pwa-register";
import { LogoGlyph } from "@/components/ui/logo";

function LoginContent() {
  const params = useSearchParams();
  const error = params.get("error");

  return (
    <div className="dark flex min-h-[100dvh] items-center justify-center bg-[#0a0506] text-white sm:p-6">
      <PwaRegistrar />
      <div
        className="relative flex min-h-[100dvh] w-full flex-col justify-end overflow-hidden px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:min-h-[780px] sm:max-w-[400px] sm:rounded-[44px] sm:border sm:border-white/10"
        style={{
          background: [
            "radial-gradient(70% 38% at 12% -2%, #d9a30c 0%, transparent 100%)",
            "radial-gradient(110% 52% at 92% 2%, #ff8a00 0%, transparent 100%)",
            "radial-gradient(105% 46% at 68% 42%, #ff1606 18%, transparent 100%)",
            "linear-gradient(180deg, #ff6a00 0%, #e81d04 34%, #6e0904 60%, #170303 76%, #070202 100%)",
          ].join(","),
        }}
      >
        <svg
          viewBox="110 110 295 295"
          role="img"
          aria-label="Chelav logo"
          className="h-12 w-12"
        >
          <LogoGlyph />
        </svg>
        <p className="mt-2 text-sm font-bold tracking-tight">Chelav</p>
        <h1 className="mt-2 max-w-[19rem] font-serif text-[40px] italic leading-[1.02]">
          Spend smarter, track every rupee.
        </h1>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-2xl border border-white/20 bg-black/40 px-4 py-3 text-xs"
          >
            {error === "AccessDenied"
              ? "Access denied. This Google account is not on the ALLOWED_USER_EMAIL whitelist."
              : "Authentication failed. Please check your Google OAuth configuration."}
          </p>
        )}

        <div className="mt-7 space-y-2.5">
          <button
            type="button"
            onClick={() => signIn("google", { callbackUrl: "/" })}
            className="h-[52px] w-full rounded-full border border-white/10 bg-white/[0.09] text-sm font-semibold backdrop-blur-xl transition hover:bg-white/15 active:scale-[0.98]"
          >
            Continue with Google
          </button>
          <InstallAppButton />
        </div>
        <p className="mt-3 text-center text-[11px] leading-relaxed text-white/45">
          Private access: only your whitelisted Google account can sign in. Data
          stays in your own Google Sheet.
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginContent />
    </Suspense>
  );
}
