"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  Building2,
  Check,
  ChevronDown,
  CreditCard as CardIcon,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  BANK_PRESETS,
  resolveBankPreset,
  type BankPreset,
} from "@/lib/bank-logos";
import { cn } from "@/lib/utils";
import { UpiLogoSvg } from "./payment-mode-icon";

type LogoSize = "xs" | "sm" | "md" | "lg";

const SIZE_CLASSES: Record<LogoSize, string> = {
  xs: "h-6 w-6 rounded-[7px]",
  sm: "h-8 w-8 rounded-[10px]",
  md: "h-10 w-10 rounded-xl",
  lg: "h-12 w-12 rounded-2xl",
};

const ICON_FALLBACK_CLASSES: Record<LogoSize, string> = {
  xs: "h-3.5 w-3.5",
  sm: "h-4 w-4",
  md: "h-5 w-5",
  lg: "h-6 w-6",
};

/**
 * Renders square mobile-app-style emblem icons (without wide text banners)
 * so every bank is instantly recognizable even at small avatar sizes.
 */
function BankAppIconSvg({ preset }: { preset: BankPreset }) {
  const uid = React.useId().replace(/:/g, "");

  switch (preset.id) {
    case "federal":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient
              id={`${uid}-fed-gold`}
              x1="0"
              y1="22"
              x2="0"
              y2="28"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#9E6204" />
              <stop offset="55%" stopColor="#E49111" />
              <stop offset="100%" stopColor="#F9A61A" />
            </linearGradient>
            <linearGradient
              id={`${uid}-fed-blue`}
              x1="0"
              y1="32"
              x2="0"
              y2="37"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#002F61" />
              <stop offset="100%" stopColor="#004E96" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" fill="#FFFFFF" />
          {/* Official 2025/2026 Federal Bank Fortuna ribbon "F" mark */}
          <path
            d="M14.0 31.8 L27.0 31.8 L24.2 46.8 C23.5 50.3 21.4 52.0 17.6 52.0 L10.2 52.0 Z"
            fill={`url(#${uid}-fed-blue)`}
          />
          <path
            d="M15.6 22.0 L43.6 22.0 L42.5 27.6 C41.8 31.2 39.4 33.0 35.6 33.0 L20.8 33.0 C16.6 33.0 14.6 33.5 13.5 34.6 L15.6 22.0 Z"
            fill={`url(#${uid}-fed-gold)`}
          />
          <path
            d="M19.0 12.0 L54.0 12.0 L52.9 17.6 C52.2 21.0 49.8 22.6 46.0 22.6 L21.6 22.6 C17.4 22.6 15.8 23.1 15.1 24.4 L17.4 13.5 C17.7 12.4 18.2 12.0 19.0 12.0 Z"
            fill="#004E96"
          />
        </svg>
      );

    case "canara":
      return (
        <svg
          viewBox="79 -19 92 92"
          className="h-full w-full"
          aria-hidden="true"
        >
          <rect x="79" y="-19" width="92" height="92" fill="#FFFFFF" />
          {/* Official Canara Bank interlocking Azure Blue (#019EEC) & Gold (#FFB600) triangles emblem */}
          <path
            d="m 120.89,55.50 8.89,-11.73 -6.68,-0.92 -3.76,4.53 c -0.82,0.99 -2.18,0.39 -2.89,-0.11 L 97.19,33.53 c -0.73,-0.52 -0.11,-1.43 0.64,-1.56 l 19.29,-3.18 2.31,-3.93 -30.12,4.96 c -1.12,0.18 -1.98,1.46 -0.95,2.30 l 28.25,23.20 c 1.00,0.82 3.14,1.68 4.28,0.17"
            fill="#FFB600"
          />
          <path
            d="m 139.68,-2.72 23.18,42.24 c 2.36,4.31 -0.01,8.79 -4.07,8.23 l -26.87,-3.69 2.67,-4.55 19.39,2.51 c 2.02,0.28 1.80,-1.11 0.95,-2.66 L 138.58,5.26 C 138.24,4.63 137.07,4.30 136.67,4.98 L 118.57,35.82 c -0.54,0.91 -0.69,1.52 0.48,1.68 l 7.66,0.99 -3.61,4.35 -9.72,-1.34 c -1.81,-0.25 -2.61,-1.88 -1.53,-3.71 l 23.32,-39.73 c 1.05,-1.79 3.05,-3.46 4.52,-0.79"
            fill="#019EEC"
          />
          <path
            d="m 133.14,39.32 1.88,-2.48 8.29,-10.95 c 1.85,-2.43 1.46,-5.19 -1.05,-4.78 l -14.63,2.41 -1.86,3.85 7.84,-1.29 c 1.69,-0.28 2.03,1.64 0.71,3.23 l -5.32,6.41 -2.30,2.77 -6.36,7.67 5.23,3.15 7.56,-9.98"
            fill="#FFB500"
          />
        </svg>
      );

    case "sbi":
      return (
        <svg
          viewBox="-70 -70 640 640"
          className="h-full w-full"
          aria-hidden="true"
        >
          <rect x="-70" y="-70" width="640" height="640" fill="#FFFFFF" />
          {/* Official State Bank of India keyhole disc (#1166DD) */}
          <path
            fill="#1166DD"
            d="m234,499a249,249 0 1,1 32,0V295a45,45 0 1,0-32,0"
          />
        </svg>
      );

    case "sib":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#C8102E" />
          {/* Official South Indian Bank red/white bold SIB emblem */}
          <rect
            x="9"
            y="18"
            width="46"
            height="28"
            rx="7"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.35"
            strokeWidth="2"
          />
          <text
            x="32"
            y="38.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="19"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
            letterSpacing="1"
          >
            SIB
          </text>
        </svg>
      );

    case "hdfc":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#FFFFFF" />
          {/* Official HDFC Bank (#ED232A red & #004C8F blue) square mark */}
          <rect x="11" y="11" width="42" height="42" fill="#ED232A" />
          <rect x="20" y="20" width="24" height="24" fill="#FFFFFF" />
          <rect x="29.5" y="11" width="5" height="42" fill="#FFFFFF" />
          <rect x="11" y="29.5" width="42" height="5" fill="#FFFFFF" />
          <rect x="25.5" y="25.5" width="13" height="13" fill="#004C8F" />
        </svg>
      );

    case "icici":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-icici`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F37E20" />
              <stop offset="100%" stopColor="#9E2A2B" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" fill={`url(#${uid}-icici)`} />
          {/* Official ICICI orange/maroon circle & italicized lowercase 'i' mark */}
          <circle
            cx="32"
            cy="32"
            r="22"
            fill="#B02A24"
            stroke="#FFB26B"
            strokeOpacity="0.65"
            strokeWidth="2"
          />
          <circle cx="36" cy="18.5" r="3.8" fill="#FFFFFF" />
          <path
            d="M27 27.5h8.2l-3.9 19.5h-6.6l3.3-14.2h-4l3-5.3Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case "axis":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#FFFFFF" />
          {/* Official Axis Bank folded burgundy (#97144D) 'A' mark */}
          <path d="M32 11 11 49h12.6L38.3 22.1 32 11Z" fill="#97144D" />
          <path d="M34.2 35.8 41.8 49H53L45.4 35.8H34.2Z" fill="#AE275F" />
        </svg>
      );

    case "kerala-bank":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#FFFFFF" />
          {/* Official Kerala Bank circle of 14 district dots + pitched roof & green agriculture leaf */}
          <g fill="#B91C1C">
            <circle cx="32" cy="10.5" r="2.2" />
            <circle cx="41.4" cy="12.6" r="2.2" />
            <circle cx="48.8" cy="18.5" r="2.2" />
            <circle cx="52.9" cy="27.2" r="2.2" />
            <circle cx="52.9" cy="36.8" r="2.2" />
            <circle cx="48.8" cy="45.5" r="2.2" />
            <circle cx="41.4" cy="51.4" r="2.2" />
            <circle cx="32" cy="53.5" r="2.2" />
            <circle cx="22.6" cy="51.4" r="2.2" />
            <circle cx="15.2" cy="45.5" r="2.2" />
            <circle cx="11.1" cy="36.8" r="2.2" />
            <circle cx="11.1" cy="27.2" r="2.2" />
            <circle cx="15.2" cy="18.5" r="2.2" />
            <circle cx="22.6" cy="12.6" r="2.2" />
          </g>
          <path d="M19 30 32 19l13 11h-3.5v12h-19V30H19Z" fill="#D97706" />
          <path d="M25 42c0-6 4.5-10 12-10-1 6-5.5 10-12 10Z" fill="#15803D" />
        </svg>
      );

    case "kgb":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#15803D" />
          {/* Kerala Gramin Bank golden leaves emblem */}
          <path
            d="M32 49V20M32 20c-8 0-14 6-14 14 8 0 14-6 14-14Zm0 0c8 0 14 6 14 14-8 0-14-6-14-14Z"
            fill="#FACC15"
            stroke="#FEF08A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="16" r="3.5" fill="#FFFFFF" />
        </svg>
      );

    case "csb":
      return (
        <svg
          viewBox="62 60 100 100"
          className="h-full w-full"
          aria-hidden="true"
        >
          <rect x="62" y="60" width="100" height="100" fill="#03428E" />
          {/* Official CSB Bank 3 interlocking Tangelo Orange (#F37024) crescents */}
          <path
            fill="#F37024"
            d="M109.72,99.41a25.14,25.14,0,0,0-20.83,11.06,18.85,18.85,0,1,1,0,28.2,25.16,25.16,0,1,0,20.83-39.26"
          />
          <path
            fill="#F37024"
            d="M112.51,74.77A25.16,25.16,0,0,0,110,98.21,18.88,18.88,0,1,1,133.34,114a25.16,25.16,0,1,0-20.83-39.26"
          />
          <path
            fill="#F37024"
            d="M95.78,133a25.1,25.1,0,0,0,17.5-15.8,18.86,18.86,0,1,1-6.85-27.36A25.16,25.16,0,1,0,95.78,133"
          />
        </svg>
      );

    case "dhanlaxmi":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#5B1A5C" />
          {/* Official Dhanlaxmi Bank purple & gold lotus prosperity emblem */}
          <path d="M32 13c4 7 6 14 0 23-6-9-4-16 0-23Z" fill="#F4B41A" />
          <path
            d="M16 33c5-5 11-6 15-2-2 6-6 9-12 9-2-2-3-4-3-7Zm32 0c-5-5-11-6-15-2 2 6 6 9 12 9 2-2 3-4 3-7Z"
            fill="#FFFFFF"
            fillOpacity="0.92"
          />
          <path d="M21 44h22l-3 5H24l-3-5Z" fill="#F4B41A" />
        </svg>
      );

    case "esaf":
      return (
        <svg
          viewBox="0 -100 757 757"
          className="h-full w-full"
          aria-hidden="true"
        >
          <rect x="0" y="-100" width="757" height="757" fill="#243B77" />
          {/* Official ESAF Small Finance Bank Royal Blue twin white figures emblem */}
          <g fill="#FFFFFF">
            <polygon points="270,172 171,172 171,74 270,74" />
            <polygon points="360,302 81,302 81,204 360,204" />
            <polygon points="171,483 171,204 270,204 270,483" />
            <polygon points="585,172 487,172 487,74 585,74" />
            <polygon points="676,302 397,302 397,204 676,204" />
            <polygon points="487,483 487,204 585,204 585,483" />
          </g>
        </svg>
      );

    case "union":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#FFFFFF" />
          {/* Official Union Bank of India interlocking blue (#00579C) & red (#DA251C) loops */}
          <g transform="translate(8 9) scale(0.0422)">
            <path
              d="m 772.82,0 51.35,0 c 62.71,6.09 124.63,23.63 179.04,56.78 58.96,38.1 102.75,93.78 124.21,160.38 11.4,41.61 12.6,85.44 4.2,127.71 -26.43,108.55 -53.21,217.02 -79.91,325.49 -12.65,50.56 -24.19,102.09 -52.87,145.65 -26.55,34.81 -72.97,46.07 -114.23,35.6 -27.73,-10.22 -46.81,-38.89 -41.93,-68.75 21.65,-86.34 43.33,-172.68 65.01,-259.01 16.79,-67.2 33.62,-134.39 50.39,-201.59 10.67,-43.21 6.72,-91.47 -17.4,-129.62 -29.68,-44.11 -80.42,-66.33 -131.69,-71.36 -56.9,-4.5 -114.99,9.34 -163.93,38.4 -39.5,24.08 -74.34,58.65 -93.83,100.78 -25.63,91.81 -48.62,184.42 -73.03,276.6 -9.05,28.98 -17.7,58.13 -27.51,86.84 -15.32,33.54 -53.49,54.99 -90.47,53.36 -30.58,-0.83 -58.99,-19.83 -70.48,-48.03 -6.8,-17.85 -3.77,-37.41 2.27,-55.14 28.45,-97.02 52.66,-195.21 80.17,-292.54 11.17,-41.73 30.88,-80.93 58.96,-113.97 46.8,-51.01 103.52,-93.36 167.26,-121.65 55.66,-24.99 115.65,-38.94 176.23,-44.91 z"
              fill="#00579C"
            />
            <path
              d="m 176.12,146.24 c 25.07,-1.05 51.63,4.28 70.72,21.56 17.56,17.07 15.96,43.88 10.22,66.22 -24.16,95.73 -48.55,191.41 -72.52,287.19 -14.78,61.67 -35.81,125.05 -32.96,189.07 2.41,51.66 28.59,101.66 69.92,132.78 46.51,34.47 106.79,48.13 164.08,43.24 67.3,-5.45 132.02,-34.96 181.29,-80.92 17.64,-18.06 34.43,-38.28 43.26,-62.29 27.64,-98.06 52.64,-196.83 79.48,-295.11 9.07,-31.1 21.45,-63.26 48.01,-83.3 25.81,-19.86 60.53,-25.67 91.61,-15.92 26.86,8.01 48.27,32.51 48.46,60.96 -1.5,27.09 -12.39,52.86 -18.78,79.02 -23.1,88.8 -44.8,177.99 -71.56,265.79 -24.3,63.27 -68.93,117.85 -122.42,158.65 -60.5,45.67 -133.24,71.26 -207.29,84.42 -58.02,8.42 -118.21,7.38 -175.04,-7.07 C 138.86,964.26 42.19,886.93 10.08,770.86 -1.36,728.08 -4.02,683.06 1.22,639.12 22.8,540.3 48.3,442.34 73.17,344.29 85.44,295.44 96.3,246.2 110.97,198.03 c 14.37,-27.95 43.09,-47.37 74.15,-51.79 z"
              fill="#DA251C"
            />
          </g>
        </svg>
      );

    case "bob":
      return (
        <svg
          viewBox="-7 -10 68 68"
          className="h-full w-full"
          aria-hidden="true"
        >
          <rect x="-7" y="-10" width="68" height="68" fill="#F26522" />
          {/* Official 2026 Bank of Baroda "Baroda Sun" dual-B sunburst emblem from bankofbaroda.bank.in */}
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="m28.909 44.1-21.14.018.154-.747 15.402-.445c2.955-.11 5.82-.273 8.593-1.22 5.693-1.911 10.226-5.797 11.559-10.611 1.432-5.16-1.859-10.183-8.06-10.62 5.25-1.547 9.728-4.887 10.915-9.183 1.55-5.587-1.25-8.408-5.983-9.437 7.869-.127 14.015 2.53 11.921 10.084-1.188 4.304-5.775 7.571-10.996 9 6.128.455 9.482 6.316 7.86 11.421-1.696 5.315-5.966 8.618-11.65 10.52-2.773.947-5.647 1.11-8.593 1.22h.018Z"
            fill="#FFFFFF"
          />
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="m17.813 41.433-9.917.492c0-.255.009-.2-.018-.446l25.129-7.463.081-.91-25.664 6.662c-.081-.246-.09-.173-.19-.41l26.86-14.934-.272-.746L6.372 37.92c-.162-.236-.09-.136-.29-.346L38.02 7.634l-.39-.81L4.913 36.51c-.154-.11-.253-.191-.417-.291L27.912 2.392h-.988L2.964 35.518a7.283 7.283 0 0 0-.417-.128L16.462 2.338h-.888L.607 35.136H0L9.69.008l18.095.055c8.558-.492 15.32 1.829 13.1 9.855-1.188 4.305-5.666 7.645-10.888 9.073l-.027.119c6.2.437 9.69 5.442 8.258 10.602-1.332 4.814-6.1 8.581-11.794 10.483-2.774.947-5.647 1.11-8.594 1.22l-.027.018Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case "kotak":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#FFFFFF" />
          {/* Official Kotak Mahindra Bank red (#ED1C24) & deep blue (#003366) "Infinity Ka" */}
          <rect x="6" y="6" width="52" height="52" rx="11" fill="#ED1C24" />
          <path
            d="M23.5 23.5c-5.2 0-8.8 3.8-8.8 8.5s3.6 8.5 8.8 8.5c7 0 10-17 17-17 5.2 0 8.8 3.8 8.8 8.5s-3.6 8.5-8.8 8.5c-7 0-10-17-17-17Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="5"
            strokeLinejoin="round"
          />
          <rect x="29.5" y="15" width="5" height="34" rx="2.5" fill="#003366" />
        </svg>
      );

    case "indian-bank":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#1E3A8A" />
          {/* Official Indian Bank Banyan Tree / prosperity emblem */}
          <path
            d="M32 13c9 0 16 5.5 16 12.5 0 4.5-3.2 8-7.5 9.2H23.5C19.2 33.5 16 30 16 25.5 16 18.5 23 13 32 13Z"
            fill="#F59E0B"
          />
          <path
            d="M28.5 34h7v14h-7V34Zm-9 0h3.5v11h-3.5V34Zm21.5 0h3.5v11H41V34Z"
            fill="#FFFFFF"
          />
          <rect
            x="18"
            y="48"
            width="28"
            height="3.5"
            rx="1.75"
            fill="#F59E0B"
          />
        </svg>
      );

    case "iob":
      return (
        <svg
          viewBox="-40 -135 560 560"
          className="h-full w-full"
          aria-hidden="true"
        >
          <rect x="-40" y="-135" width="560" height="560" fill="#FFFFFF" />
          {/* Official Indian Overseas Bank stepped Royal Blue (#013CC8) chevron peaks */}
          <path
            d="m 245,15 112.5,106.3 -10.3,10.4 -102,-96.3 -99.9,99.4 -10.7,-10.2 L 245,15 Z"
            fill="#013CC8"
          />
          <path
            d="m 125,130 112.5,106.4 -10.3,10.3 -101.9,-96.3 -100.2,99.3 -10.6,-10 L 125,130 Z"
            fill="#013CC8"
          />
          <path
            d="m 363,161 94.3,88.5 -10.4,10.5 -83.5,-78.8 -82.4,81.3 -10.8,-10.1 L 363,161 Z"
            fill="#013CC8"
          />
        </svg>
      );

    case "pnb":
      return (
        <svg viewBox="-3 -3 68 68" className="h-full w-full" aria-hidden="true">
          <rect x="-3" y="-3" width="68" height="68" fill="#9E173B" />
          {/* Official Punjab National Bank maroon (#9E173B) & gold (#FAB90C) "प" monogram */}
          <path
            d="m53.114.795h-44.707c-4.178 0-7.613 3.47-7.613 7.71v44.511c0 4.238 3.435 7.709 7.613 7.709h44.707c4.203 0 7.615-3.471 7.615-7.709v-44.51c0-4.24-3.412-7.71-7.615-7.71"
            fill="#9E173B"
          />
          <path
            d="m42 8.622h10.913v44.286h-10.913v-12.54c-9.613 3.515-18.602 3.825-26.86-4.266-3.421-3.56-5.35-8.41-4.543-16.86.138-1.294-.467-7.296-1.986-10.632h9.693c4.541 7.21-1.41 16.412 5.547 22.286 9.482 6.138 17.749-1.202 18.149-7.829zm-10.873 4.57c5.168 0 9.343 4.181 9.343 9.249 0 5.115-4.175 9.255-9.343 9.255-5.167 0-9.387-4.14-9.387-9.255 0-5.068 4.22-9.249 9.387-9.249"
            fill="#FAB90C"
            fillRule="evenodd"
          />
        </svg>
      );

    case "idfc":
      return (
        <svg viewBox="0 0 71 71" className="h-full w-full" aria-hidden="true">
          <rect width="71" height="71" fill="#9D1D27" />
          {/* Official IDFC FIRST Bank burgundy & white square stacked bars emblem */}
          <path
            fillRule="evenodd"
            fill="#FFFFFF"
            d="M 15.37 15.37 L 55.63 15.37 L 55.63 55.64 L 15.36 55.64 Z M 59.02 11.98 L 11.97 11.98 L 11.97 59.02 L 59.02 59.02 Z"
          />
          <path
            fill="#FFFFFF"
            d="M 19.67 27.38 H 51.32 V 19.68 H 19.67 Z M 19.67 51.32 H 27.37 V 43.63 H 19.67 Z M 19.67 39.35 H 39.34 V 31.65 H 19.67 Z"
          />
        </svg>
      );

    case "indusind":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#98272A" />
          {/* IndusInd Bank emblem sphere & crest */}
          <circle
            cx="32"
            cy="32"
            r="19"
            fill="none"
            stroke="#F59E0B"
            strokeWidth="3.5"
          />
          <path
            d="M21 37c2.5-6 7-10 11-10s8.5 4 11 10H21Zm4-14 4 4M43 23l-4 4"
            fill="#FFFFFF"
            stroke="#FFFFFF"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="34" r="3" fill="#98272A" />
        </svg>
      );

    case "boi":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#004B8D" />
          {/* Official Bank of India saffron-orange (#F37021) 5-point Star */}
          <polygon
            points="32,12 37.2,25.5 51.5,26.3 40.3,35.4 44,49.5 32,41.6 20,49.5 23.7,35.4 12.5,26.3 26.8,25.5"
            fill="#F37021"
          />
          <circle cx="32" cy="32.5" r="5" fill="#004B8D" />
        </svg>
      );

    case "yes":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#005192" />
          {/* Official Yes Bank deep blue (#005192), crimson ribbon (#C4261B) & tick wing */}
          <path d="M14 21h10l8 12 10-16h10L34 45h-8L14 21Z" fill="#FFFFFF" />
          <path d="M35 16 49 12 33 48h-8l10-32Z" fill="#C4261B" />
        </svg>
      );

    case "rbl":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#1E3A8A" />
          <polygon points="18,46 32,16 46,46" fill="#DC2626" />
          <polygon points="25,46 32,29 39,46" fill="#FFFFFF" />
        </svg>
      );

    case "amex":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#006FCF" />
          <rect
            x="10"
            y="10"
            width="44"
            height="44"
            rx="8"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.4"
            strokeWidth="2"
          />
          <text
            x="32"
            y="36"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="14"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
            letterSpacing="0.5"
          >
            AMEX
          </text>
        </svg>
      );

    case "onecard":
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill="#000000" />
          {/* Official OneCard monochrome "(1)ne / card" mark optically centered with safe circular padding */}
          <g transform="translate(32 24.5) scale(0.92) translate(-32.15 -26.5)">
            <circle cx="19.5" cy="26.5" r="6.8" fill="#FFFFFF" />
            <path
              d="M18.3 22.1H21.2V30.9H18.1V25.3H16.3V23.4C17.3 23.4 17.9 22.9 18.3 22.1Z"
              fill="#000000"
            />
            <path
              d="M27.9 20H30.9V21.5C31.6 20.4 32.8 19.7 34.3 19.7C36.8 19.7 38.2 21.4 38.2 24.3V33.3H35V24.9C35 23.2 34.1 22.3 32.9 22.3C31.7 22.3 31 23.2 31 24.8V33.3H27.9V20Z"
              fill="#FFFFFF"
            />
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M51.5 27.5C51.6 27.1 51.6 26.6 51.6 26.1C51.6 22.2 49.1 19.7 45.6 19.7C42.1 19.7 39.7 22.5 39.7 26.5C39.7 30.6 42.2 33.3 45.9 33.3C48.4 33.3 50.2 32.2 51.1 30.4L48.6 29C48 30.1 47.1 30.7 45.9 30.7C44.1 30.7 43 29.5 42.8 27.5H51.5ZM42.8 25.2H48.4C48.3 23.2 47.2 22.2 45.6 22.2C44.1 22.2 43 23.2 42.8 25.2Z"
              fill="#FFFFFF"
            />
          </g>
          {/* Crisp geometric "card" wordmark */}
          <g
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M25.5 39.3 A2.65 3.1 0 1 0 25.5 43.7" />
            <circle cx="29.7" cy="41.5" r="2.55" />
            <path d="M32.25 38.95 V44.1" />
            <path d="M34.55 38.95 V44.1 M34.55 40.7 C34.8 39.2 36.0 38.9 37.0 39.15" />
            <circle cx="40.35" cy="41.5" r="2.55" />
            <path d="M42.9 35.1 V44.1" />
          </g>
        </svg>
      );

    case "upi-wallet":
      return <UpiLogoSvg className="h-full w-full" />;

    default:
      return (
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <rect width="64" height="64" fill={preset.bgHex} />
          <text
            x="32"
            y="37"
            textAnchor="middle"
            fill={preset.fgHex}
            fontSize="16"
            fontWeight="800"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            {preset.shortName.slice(0, 4)}
          </text>
        </svg>
      );
  }
}

export function BankLogo({
  logoKey,
  hint,
  kind = "bank",
  size = "md",
  className,
}: {
  logoKey?: string | null;
  hint?: string | null;
  kind?: "bank" | "card";
  size?: LogoSize;
  className?: string;
}) {
  const preset = resolveBankPreset(logoKey, hint);

  if (!preset) {
    return (
      <div
        className={cn(
          "flex shrink-0 items-center justify-center",
          SIZE_CLASSES[size],
          kind === "card"
            ? "bg-brand-500/15 text-brand-400"
            : "bg-cyan-500/15 text-cyan-400",
          className
        )}
      >
        {kind === "card" ? (
          <CardIcon className={ICON_FALLBACK_CLASSES[size]} />
        ) : (
          <Building2 className={ICON_FALLBACK_CLASSES[size]} />
        )}
      </div>
    );
  }

  return (
    <div
      title={preset.name}
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden shadow-sm ring-1 ring-black/10 dark:ring-white/15",
        SIZE_CLASSES[size],
        className
      )}
    >
      <BankAppIconSvg preset={preset} />
    </div>
  );
}

export function BankLogoPicker({
  value,
  onChange,
  bankHint,
  kind = "bank",
}: {
  value: string;
  onChange: (logoKey: string, bankName?: string) => void;
  bankHint?: string;
  kind?: "bank" | "card";
}) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const searchRef = React.useRef<HTMLInputElement>(null);

  const resolved = resolveBankPreset(value, bankHint);
  const isAutoMatched = !value && Boolean(resolved);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return BANK_PRESETS;
    return BANK_PRESETS.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.shortName.toLowerCase().includes(q) ||
        b.aliases.some((a) => a.includes(q))
    );
  }, [search]);

  const keralaList = React.useMemo(
    () => filtered.filter((b) => b.keralaPopular),
    [filtered]
  );
  const otherList = React.useMemo(
    () => filtered.filter((b) => !b.keralaPopular),
    [filtered]
  );

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  const openPicker = () => {
    setSearch("");
    setOpen(true);
    requestAnimationFrame(() => searchRef.current?.focus());
  };

  const renderIconGrid = (items: BankPreset[]) => (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {items.map((preset) => {
        const selected = (value || resolved?.id) === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              onChange(preset.id, preset.name);
              setOpen(false);
            }}
            className={cn(
              "group relative flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition-all active:scale-95",
              selected
                ? "border-brand-500/50 bg-brand-500/15 ring-1 ring-brand-500/30"
                : "border-border/60 bg-background/45 hover:border-foreground/20 hover:bg-accent/70"
            )}
          >
            {selected && (
              <span className="absolute right-1.5 top-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-brand-500 text-white shadow-sm">
                <Check className="h-2.5 w-2.5" />
              </span>
            )}
            <BankLogo logoKey={preset.id} size="lg" className="shadow-md" />
            <div className="w-full min-w-0">
              <span className="block truncate text-[11px] font-semibold text-foreground">
                {preset.shortName}
              </span>
              <span className="block truncate text-[10px] text-muted-foreground">
                {preset.name}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="relative w-full">
      <button
        type="button"
        onClick={openPicker}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-2xl border border-input bg-background/50 px-2.5 py-1.5 text-left text-sm shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          open && "ring-2 ring-ring"
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <BankLogo logoKey={value} hint={bankHint} kind={kind} size="xs" />
          <span className="truncate text-foreground">
            {resolved ? resolved.name : "Tap to choose icon..."}
          </span>
          {isAutoMatched && (
            <span className="hidden rounded-full bg-brand-500/15 px-1.5 py-0.5 text-[10px] font-medium text-brand-400 sm:inline">
              Auto
            </span>
          )}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150",
            open && "rotate-180 text-foreground"
          )}
        />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Choose bank logo"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-0 pt-[env(safe-area-inset-top)] backdrop-blur-sm sm:items-center sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="sheet flex max-h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)] w-full flex-col rounded-t-[28px] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-4 shadow-2xl sm:max-h-[85dvh] sm:max-w-lg sm:rounded-[28px] sm:p-5 sm:pb-5"
            >
              <div
                aria-hidden="true"
                className="mx-auto mb-3 h-1 w-10 rounded-full bg-border sm:hidden"
              />

              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold tracking-tight text-foreground">
                    Choose Bank App Icon
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Tap an icon to match your bank or card
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close bank picker"
                  className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-3 flex items-center gap-2 border-b border-border/60 pb-3">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    ref={searchRef}
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search Federal, Canara, SBI, SIB, HDFC..."
                    className="flex h-9 w-full rounded-xl border border-input bg-background/70 pl-9 pr-3 text-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onChange("");
                    setOpen(false);
                  }}
                  title="Auto-detect from bank name"
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-border/70 bg-background/50 px-3 text-xs font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground"
                >
                  <Sparkles className="h-3.5 w-3.5 text-brand-400" /> Auto
                </button>
              </div>

              <div className="app-scroll flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1">
                {keralaList.length > 0 && (
                  <div className="space-y-2">
                    <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Kerala &amp; Popular Banks
                    </p>
                    {renderIconGrid(keralaList)}
                  </div>
                )}

                {otherList.length > 0 && (
                  <div className="space-y-2 border-t border-border/60 pt-3">
                    <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Other Banks &amp; Wallets
                    </p>
                    {renderIconGrid(otherList)}
                  </div>
                )}

                {filtered.length === 0 && (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    No matching bank icons — tap &ldquo;Auto&rdquo; to use the
                    default icon.
                  </p>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
