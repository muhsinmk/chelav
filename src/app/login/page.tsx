"use client";

import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, Lock, ShieldCheck, Sheet, Smartphone } from "lucide-react";
import { InstallAppButton, PwaRegistrar } from "@/components/pwa-register";
import { LogoGlyph } from "@/components/ui/logo";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.08.73-2.46 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.15 7.21 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.03 14.02A7.18 7.18 0 0 1 4.65 12c0-.7.13-1.38.38-2.02V6.84H1.03A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.03 5.16l4-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.85 1.03 6.84l4 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
      />
    </svg>
  );
}

function LoginContent() {
  const params = useSearchParams();
  const error = params.get("error");

  return (
    <div
      className="dark relative flex min-h-[100dvh] w-full flex-col justify-end overflow-x-hidden pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+0.5rem))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pt-[max(1.5rem,calc(env(safe-area-inset-top)+0.5rem))] text-white lg:justify-center lg:px-12 lg:py-12"
      style={{
        background: [
          "radial-gradient(70% 42% at 12% -2%, #d9a30c 0%, transparent 100%)",
          "radial-gradient(95% 55% at 88% 4%, #ff8a00 0%, transparent 100%)",
          "radial-gradient(90% 48% at 62% 42%, #ff1606 16%, transparent 100%)",
          "linear-gradient(180deg, #ff6a00 0%, #d41b05 32%, #5e0804 58%, #160303 78%, #070202 100%)",
        ].join(","),
      }}
    >
      <PwaRegistrar />

      <div className="mx-auto flex w-full flex-col lg:max-w-6xl lg:flex-row lg:items-center lg:justify-between lg:gap-14">
        {/* Brand & Editorial Hero */}
        <div className="flex flex-col lg:max-w-xl">
          <div className="flex items-center gap-3">
            <svg
              viewBox="110 110 295 295"
              role="img"
              aria-label="Chelav logo"
              className="h-12 w-12 lg:h-14 lg:w-14"
            >
              <LogoGlyph />
            </svg>
            <span className="text-base font-bold tracking-tight lg:text-lg">
              Chelav
            </span>
          </div>

          <h1 className="mt-4 max-w-[20rem] font-serif text-[36px] italic leading-[1.04] sm:text-[42px] lg:max-w-xl lg:text-[64px] lg:leading-[1.02]">
            Spend smarter, track every rupee.
          </h1>

          <p className="mt-4 hidden max-w-md text-sm leading-relaxed text-white/75 lg:block">
            Personal expense tracker, credit cards, bank accounts, EMIs, and
            monthly budgets synced privately to your own Google Sheet.
          </p>

          <div className="mt-6 hidden flex-wrap gap-2.5 lg:flex">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/30 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
              <Sheet className="h-3.5 w-3.5 text-amber-300" />
              Google Sheets Backed
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/30 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
              Single-Owner Whitelist
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/30 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
              <Smartphone className="h-3.5 w-3.5 text-orange-300" />
              Installable PWA
            </span>
          </div>
        </div>

        {/* Sign-in Action Card */}
        <div className="relative mt-7 w-full overflow-hidden lg:mt-0 lg:max-w-[420px] lg:rounded-[30px] lg:border lg:border-white/15 lg:bg-[#0d0709]/85 lg:p-8 lg:shadow-[0_32px_90px_-16px_rgba(0,0,0,0.85)] lg:ring-1 lg:ring-inset lg:ring-white/10 lg:backdrop-blur-2xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 hidden h-px bg-gradient-to-r from-transparent via-white/35 to-transparent lg:block"
          />

          <div className="mb-6 hidden lg:block">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
              <Lock className="h-3 w-3" />
              Private Owner Portal
            </span>
            <h2 className="mt-3.5 text-2xl font-bold tracking-tight text-white">
              Welcome back
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-white/60">
              Sign in with your authorized Google account to sync your ledger
              and Google Sheet.
            </p>
          </div>

          {error && (
            <p
              role="alert"
              className="mb-4 rounded-2xl border border-rose-400/30 bg-rose-950/60 px-4 py-3 text-xs text-rose-100"
            >
              {error === "AccessDenied"
                ? "Access denied. This Google account is not on the ALLOWED_USER_EMAIL whitelist."
                : "Authentication failed. Please check your Google OAuth configuration."}
            </p>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => signIn("google", { callbackUrl: "/" })}
              className="group flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-white px-5 text-sm font-semibold text-zinc-950 shadow-[0_12px_30px_-8px_rgba(255,255,255,0.3)] transition-all hover:bg-zinc-100 active:scale-[0.985]"
            >
              <GoogleMark />
              <span>Continue with Google</span>
              <ArrowRight className="h-4 w-4 text-zinc-500 transition-transform group-hover:translate-x-0.5" />
            </button>
            <InstallAppButton />
          </div>

          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-3 text-[11px] leading-relaxed text-white/65">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <p>
              Restricted to your whitelisted Google account. All financial
              records remain stored solely in your private Google Sheet.
            </p>
          </div>
        </div>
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
