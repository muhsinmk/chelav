"use client";

import * as React from "react";
import { Building2 } from "lucide-react";
import { getRentPlatformPreset } from "@/lib/rent-platforms";
import { cn } from "@/lib/utils";

type LogoSize = "xs" | "sm" | "md";

const SIZE_CLASSES: Record<LogoSize, string> = {
  xs: "h-6 w-6 rounded-[7px]",
  sm: "h-8 w-8 rounded-[10px]",
  md: "h-10 w-10 rounded-xl",
};

function PlatformSvg({ id }: { id: string }) {
  const uid = React.useId().replace(/:/g, "");

  switch (id) {
    case "cred":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#0F0F0F" />
          {/* Minimalist CRED obsidian monolith & dual-stroke geometric C emblem */}
          <path
            d="M17 13h30v23c0 10.5-15 17-15 17s-15-6.5-15-17V13Z"
            fill="none"
            stroke="#F8F8F8"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path
            d="M38.5 23.5a9.5 9.5 0 1 0 0 13.5"
            fill="none"
            stroke="#F8F8F8"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
        </svg>
      );

    case "cheq":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-cheq`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#163B44" />
              <stop offset="100%" stopColor="#0D252B" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" fill={`url(#${uid}-cheq)`} />
          {/* CheQ violet arc + mint green check mark ("C + ✓") */}
          <path
            d="M44 20a16 16 0 1 0-1.5 24"
            fill="none"
            stroke="#9C7AF3"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <path
            d="M23 32.5 30 39.5 48 21.5"
            fill="none"
            stroke="#38D67B"
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "supermoney":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#4D43FE" />
          {/* Official Flipkart super.money bold electric blue + kinetic S mark */}
          <path
            d="M42.5 18.5c-2.5-2.2-6-3.3-10.3-3.3-6.6 0-11.2 3.4-11.2 8.4 0 5.3 4.4 7.3 11.4 8.7 5.7 1.1 8 2.4 8 5.2 0 3-2.9 4.9-7.8 4.9-4.2 0-7.7-1.4-10.4-4l-4.2 6.3c3.5 3.1 8.5 4.8 14.4 4.8 9.2 0 15.6-4.5 15.6-12.2 0-6.5-4.3-10.1-13-11.8-5.1-1-7-1.8-7-3.8 0-1.9 1.9-3.1 4.9-3.1 3 0 5.4.9 7.6 2.5l2-2.6Z"
            fill="#FFFFFF"
          />
          <circle cx="48.5" cy="17.5" r="4" fill="#B8FF57" />
        </svg>
      );

    case "nobroker":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#FD3752" />
          {/* House outline with crossed brokerage badge */}
          <path
            d="M15 31 32 16l17 15v18H15V31Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="4.2"
            strokeLinejoin="round"
          />
          <path
            d="M25 49V36h14v13"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.8"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "phonepe":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#5F259F" />
          {/* PhonePe vibrant purple emblem */}
          <circle cx="32" cy="32" r="21" fill="#FFFFFF" fillOpacity="0.14" />
          <text
            x="32"
            y="42"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="30"
            fontWeight="800"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            पे
          </text>
        </svg>
      );

    case "paytm":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#FFFFFF" />
          <path d="M0 44h64v20H0V44Z" fill="#00BAF2" />
          <text
            x="32"
            y="36"
            textAnchor="middle"
            fill="#002970"
            fontSize="24"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            Pay
          </text>
          <text
            x="32"
            y="57"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="12"
            fontWeight="800"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            tm
          </text>
        </svg>
      );

    default:
      return null;
  }
}

export function RentPlatformLogo({
  platform,
  size = "sm",
  className,
}: {
  platform?: string | null;
  size?: LogoSize;
  className?: string;
}) {
  const preset = getRentPlatformPreset(platform);
  const iconFallback =
    size === "xs" ? "h-3.5 w-3.5" : size === "md" ? "h-5 w-5" : "h-4 w-4";

  if (!preset || preset.id === "other") {
    return (
      <span
        title={preset?.name ?? "Rent Platform"}
        className={cn(
          "inline-flex shrink-0 items-center justify-center bg-muted/80 text-muted-foreground ring-1 ring-border",
          SIZE_CLASSES[size],
          className
        )}
      >
        <Building2 className={iconFallback} />
      </span>
    );
  }

  return (
    <span
      title={preset.name}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden shadow-sm ring-1 ring-black/15 dark:ring-white/20",
        SIZE_CLASSES[size],
        className
      )}
      style={{ backgroundColor: preset.bgHex }}
    >
      <PlatformSvg id={preset.id} />
    </span>
  );
}
