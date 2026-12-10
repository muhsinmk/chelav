import type { CardNetwork } from "@/types/finance";
import { cn } from "@/lib/utils";

export interface CardNetworkOption {
  id: CardNetwork;
  label: string;
}

export const CARD_NETWORK_OPTIONS: CardNetworkOption[] = [
  { id: "VISA", label: "Visa" },
  { id: "RUPAY", label: "RuPay" },
  { id: "MASTERCARD", label: "Mastercard" },
  { id: "AMEX", label: "Amex" },
  { id: "DINERS", label: "Diners" },
  { id: "OTHER", label: "Other" },
];

export function resolveCardNetwork(
  explicit?: string | null,
  ...hints: Array<string | undefined | null>
): CardNetwork | undefined {
  const normalized = explicit?.trim().toUpperCase();
  if (
    normalized === "VISA" ||
    normalized === "MASTERCARD" ||
    normalized === "RUPAY" ||
    normalized === "AMEX" ||
    normalized === "DINERS" ||
    normalized === "OTHER"
  ) {
    return normalized;
  }

  const combined = hints.filter(Boolean).join(" ").toLowerCase();
  if (!combined) return undefined;
  if (combined.includes("rupay")) return "RUPAY";
  if (combined.includes("mastercard") || combined.includes("master card")) {
    return "MASTERCARD";
  }
  if (combined.includes("amex") || combined.includes("american express")) {
    return "AMEX";
  }
  if (combined.includes("diners")) return "DINERS";
  if (combined.includes("visa")) return "VISA";
  return undefined;
}

export function CardNetworkLogo({
  network,
  size = "md",
  shape = "pill",
  className,
}: {
  network?: CardNetwork | string | null;
  size?: "xs" | "sm" | "md";
  shape?: "pill" | "round";
  className?: string;
}) {
  const net = resolveCardNetwork(network);
  if (!net || net === "OTHER") return null;

  const isRound = shape === "round";
  const sizeClass = isRound
    ? size === "xs"
      ? "h-5 w-5 rounded-full p-0.5"
      : size === "sm"
        ? "h-6 w-6 rounded-full p-1"
        : "h-7 w-7 rounded-full p-1"
    : size === "xs"
      ? "h-[18px] rounded-full px-2"
      : size === "sm"
        ? "h-[22px] rounded-full px-2.5"
        : "h-7 rounded-full px-3";
  const isXs = size === "xs";
  const isMd = size === "md";

  if (net === "VISA") {
    return (
      <span
        title="Visa"
        className={cn(
          "inline-flex shrink-0 items-center justify-center bg-white/95 shadow-sm ring-1 ring-black/10",
          sizeClass,
          className
        )}
      >
        <svg
          viewBox="0 0 1000 324.68"
          className={cn(
            "w-auto",
            isRound
              ? isXs
                ? "h-[6px]"
                : "h-[7px]"
              : isXs
                ? "h-2"
                : isMd
                  ? "h-3.5"
                  : "h-2.5"
          )}
          aria-label="Visa"
        >
          {/* Official 2021+ Visa wordmark */}
          <path
            fill="#1434CB"
            d="m651.19.5c-70.93,0-134.32,36.77-134.32,104.69,0,77.9,112.42,83.28,112.42,122.42,0,16.48-18.88,31.23-51.14,31.23-45.77,0-79.98-20.61-79.98-20.61l-14.64,68.55s39.41,17.41,91.73,17.41c77.55,0,138.58-38.57,138.58-107.66,0-82.32-112.89-87.54-112.89-123.86,0-12.91,15.5-27.05,47.66-27.05,36.29,0,65.89,14.99,65.89,14.99l14.33-66.2S696.61.5,651.18.5h0ZM2.22,5.5L.5,15.49s29.84,5.46,56.72,16.36c34.61,12.49,37.07,19.77,42.9,42.35l63.51,244.83h85.14L379.93,5.5h-84.94l-84.28,213.17-34.39-180.7c-3.15-20.68-19.13-32.48-38.68-32.48,0,0-135.41,0-135.41,0Zm411.87,0l-66.63,313.53h81L494.85,5.5h-80.76Zm451.76,0c-19.53,0-29.88,10.46-37.47,28.73l-118.67,284.8h84.94l16.43-47.47h103.48l9.99,47.47h74.95L934.12,5.5h-68.27Zm11.05,84.71l25.18,117.65h-67.45l42.28-117.65h0Z"
          />
        </svg>
      </span>
    );
  }

  if (net === "RUPAY") {
    if (isRound) {
      return (
        <span
          title="RuPay"
          className={cn(
            "inline-flex shrink-0 items-center justify-center bg-white/95 shadow-sm ring-1 ring-black/10",
            sizeClass,
            className
          )}
        >
          <svg viewBox="0 0 24 24" className="h-full w-full" aria-label="RuPay">
            {/* Compact circular RuPay chevron emblem */}
            <path
              d="M5.5 7.2h5.2c1.8 0 2.9.8 2.9 2.3 0 1.4-1 2.4-2.7 2.6l2.4 4.7h-2.5l-2.1-4.4H7.7v4.4H5.5V7.2zm2.2 1.8v2h2.7c.7 0 1.2-.4 1.2-1s-.5-1-1.2-1H7.7z"
              fill="#1B3281"
            />
            <path
              d="M14.2 6.8l3.7 5.2-3.7 5.2 1.4-5.2-1.4-5.2z"
              fill="#F47920"
            />
            <path
              d="M16.4 6.8l3.7 5.2-3.7 5.2 1.4-5.2-1.4-5.2z"
              fill="#008C44"
            />
          </svg>
        </span>
      );
    }

    return (
      <span
        title="RuPay"
        className={cn(
          "inline-flex shrink-0 items-center justify-center bg-white/95 shadow-sm ring-1 ring-black/10",
          sizeClass,
          className
        )}
      >
        <svg
          viewBox="0 0 71.87 18.91"
          className={cn("w-auto", isXs ? "h-2.5" : isMd ? "h-4" : "h-3")}
          aria-label="RuPay"
        >
          {/* Official NPCI RuPay vector mark */}
          <g transform="matrix(0.35277777,0,0,-0.35277777,67.797845,1.4031532)">
            <path fill="#008C44" d="m 0,0 11.488,-22.811 -24.15,-22.822 z" />
          </g>
          <g transform="matrix(0.35277777,0,0,-0.35277777,64.991459,1.4031532)">
            <path fill="#F47920" d="M 0,0 11.471,-22.811 -12.663,-45.633 Z" />
          </g>
          <g transform="matrix(0.35277777,0,0,-0.35277777,0.01611121,14.573442)">
            <path
              fill="#1B3281"
              d="m 0,0 11.454,41.266 h 18.312 c 5.723,0 9.546,-0.906 11.491,-2.773 1.931,-1.852 2.303,-4.875 1.139,-9.124 -0.704,-2.503 -1.774,-4.604 -3.244,-6.264 -1.458,-1.663 -3.381,-2.978 -5.749,-3.945 2.009,-0.483 3.287,-1.442 3.86,-2.88 0.57,-1.438 0.504,-3.535 -0.188,-6.284 L 35.682,4.232 35.678,4.076 C 35.276,2.462 35.395,1.598 36.05,1.528 L 35.628,0 H 23.24 c 0.042,0.971 0.119,1.839 0.201,2.568 0.09,0.746 0.201,1.324 0.311,1.721 l 1.155,4.121 c 0.582,2.143 0.618,3.638 0.078,4.499 -0.545,0.884 -1.765,1.319 -3.691,1.319 H 16.088 L 12.118,0 Z m 18.664,23.527 h 5.576 c 1.954,0 3.396,0.279 4.285,0.856 0.893,0.582 1.556,1.565 1.945,2.987 0.403,1.446 0.304,2.454 -0.274,3.027 -0.577,0.582 -1.958,0.865 -4.129,0.865 h -5.256 z"
            />
          </g>
          <g transform="matrix(0.35277777,0,0,-0.35277777,26.966392,3.8309332)">
            <path
              fill="#1B3281"
              d="m 0,0 -8.444,-30.451 h -10.261 l 1.261,4.461 c -1.806,-1.774 -3.654,-3.121 -5.517,-3.982 -1.848,-0.876 -3.798,-1.307 -5.851,-1.307 -1.697,0 -3.154,0.308 -4.327,0.919 -1.187,0.609 -2.071,1.535 -2.666,2.756 -0.528,1.069 -0.758,2.389 -0.668,3.966 0.095,1.552 0.643,4.17 1.659,7.836 L -30.438,0 h 11.224 l -4.367,-15.728 c -0.638,-2.302 -0.79,-3.92 -0.479,-4.801 0.324,-0.889 1.189,-1.348 2.593,-1.348 1.414,0 2.603,0.512 3.585,1.557 0.996,1.036 1.765,2.581 2.343,4.637 L -11.208,0 Z"
            />
          </g>
          <g transform="matrix(0.35277777,0,0,-0.35277777,25.52981,14.573442)">
            <path
              fill="#1B3281"
              d="m 0,0 11.442,41.266 h 15.74 c 3.473,0 6.161,-0.205 8.078,-0.655 1.913,-0.431 3.413,-1.131 4.528,-2.118 1.397,-1.291 2.253,-2.889 2.605,-4.806 0.331,-1.917 0.135,-4.15 -0.59,-6.772 C 40.521,22.302 38.274,18.767 35.072,16.297 31.86,13.859 27.886,12.634 23.143,12.634 H 15.777 L 12.278,0 Z m 18.566,22.712 h 3.958 c 2.559,0 4.358,0.316 5.412,0.926 1.02,0.618 1.745,1.716 2.187,3.277 0.442,1.582 0.328,2.688 -0.34,3.306 -0.643,0.615 -2.286,0.926 -4.915,0.926 h -3.95 z"
            />
          </g>
          <g transform="matrix(0.35277777,0,0,-0.35277777,44.934987,14.573442)">
            <path
              fill="#1B3281"
              d="m 0,0 0.114,2.892 c -1.81,-1.355 -3.643,-2.379 -5.486,-3.019 -1.835,-0.652 -3.789,-0.983 -5.882,-0.983 -3.179,0 -5.396,0.864 -6.678,2.536 -1.266,1.675 -1.474,4.08 -0.61,7.148 0.827,3.028 2.298,5.257 4.42,6.682 2.11,1.442 5.634,2.474 10.578,3.134 0.627,0.102 1.467,0.184 2.519,0.311 3.655,0.423 5.707,1.397 6.149,2.986 0.23,0.87 0.09,1.512 -0.45,1.906 -0.521,0.409 -1.495,0.61 -2.901,0.61 -1.167,0 -2.106,-0.242 -2.876,-0.745 -0.769,-0.508 -1.343,-1.25 -1.732,-2.294 h -10.943 c 0.988,3.428 3.007,6.018 6.038,7.75 3.02,1.762 7.002,2.61 11.934,2.61 2.319,0 4.396,-0.217 6.232,-0.688 1.839,-0.451 3.183,-1.094 4.055,-1.872 1.073,-0.971 1.708,-2.078 1.889,-3.302 0.209,-1.221 -0.02,-2.971 -0.66,-5.261 L 11.003,3.424 C 10.852,2.868 10.823,2.372 10.905,1.921 11.003,1.491 11.191,1.123 11.523,0.86 L 11.27,0 Z M 2.728,13.597 C 1.536,13.118 -0.013,12.659 -1.938,12.155 -4.961,11.344 -6.662,10.262 -7.03,8.923 -7.285,8.062 -7.182,7.399 -6.761,6.895 c 0.415,-0.479 1.136,-0.721 2.152,-0.721 1.863,0 3.359,0.471 4.474,1.401 1.118,0.942 1.954,2.421 2.539,4.461 0.102,0.434 0.192,0.746 0.25,0.979 z"
            />
          </g>
          <g transform="matrix(0.35277777,0,0,-0.35277777,48.940953,18.806421)">
            <path
              fill="#1B3281"
              d="m 0,0 2.491,9.013 h 3.212 c 1.073,0 1.917,0.212 2.515,0.598 0.607,0.401 1.02,1.077 1.258,1.987 0.119,0.401 0.192,0.823 0.242,1.302 0.032,0.508 0.032,1.045 0,1.667 L 8.004,42.45 H 19.365 L 19.189,23.974 29.107,42.45 H 39.672 L 22.138,12.146 C 20.148,8.759 18.702,6.432 17.784,5.162 16.878,3.908 16.018,2.933 15.183,2.273 14.101,1.36 12.893,0.713 11.589,0.336 10.282,-0.049 8.292,-0.241 5.617,-0.241 c -0.77,0 -1.656,0.015 -2.614,0.065 C 2.052,-0.139 1.037,-0.082 0,0"
            />
          </g>
        </svg>
      </span>
    );
  }

  if (net === "MASTERCARD") {
    return (
      <span
        title="Mastercard"
        className={cn(
          "inline-flex shrink-0 items-center justify-center bg-zinc-950/90 shadow-sm ring-1 ring-black/15 dark:ring-white/20 backdrop-blur-sm",
          sizeClass,
          className
        )}
      >
        <svg
          viewBox="0 0 1000 618"
          className={cn(
            "w-auto",
            isRound
              ? isXs
                ? "h-2.5"
                : "h-3"
              : isXs
                ? "h-2.5"
                : isMd
                  ? "h-4"
                  : "h-3"
          )}
          aria-label="Mastercard"
        >
          {/* Official 2019 Mastercard interlocking symbol */}
          <path fill="#EB001B" d="m308,0a309,309 0 1,0 2,0z" />
          <path fill="#F79E1B" d="m690,0a309,309 0 1,0 2,0z" />
          <path
            fill="#FF5F00"
            d="m500,66a309,309 0 0,0 0,486 309,309 0 0,0 0-486"
          />
        </svg>
      </span>
    );
  }

  if (net === "AMEX") {
    return (
      <span
        title="American Express"
        className={cn(
          "inline-flex shrink-0 items-center justify-center bg-[#016FD0] shadow-sm ring-1 ring-white/25",
          sizeClass,
          className
        )}
      >
        {isRound ? (
          <svg
            viewBox="0 0 24 24"
            className="h-full w-full"
            aria-label="American Express"
          >
            <text
              x="12"
              y="15.5"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="9.5"
              fontWeight="900"
              fontFamily="system-ui, -apple-system, sans-serif"
              letterSpacing="0.3"
            >
              AX
            </text>
          </svg>
        ) : (
          <svg
            viewBox="0 0 54 20"
            className={cn("w-auto", isXs ? "h-2.5" : isMd ? "h-4" : "h-3")}
            aria-label="American Express"
          >
            <text
              x="27"
              y="14"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="11"
              fontWeight="900"
              fontFamily="system-ui, -apple-system, sans-serif"
              letterSpacing="0.8"
            >
              AMEX
            </text>
          </svg>
        )}
      </span>
    );
  }

  return (
    <span
      title="Diners Club"
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1 bg-white/95 shadow-sm ring-1 ring-black/10",
        sizeClass,
        className
      )}
    >
      {isRound ? (
        <svg
          viewBox="0 0 22 22"
          className="h-full w-full"
          aria-label="Diners Club"
        >
          <circle
            cx="11"
            cy="11"
            r="7.2"
            fill="none"
            stroke="#0079BE"
            strokeWidth="2.1"
          />
          <rect x="9.5" y="5.8" width="3" height="10.4" rx="1" fill="#0079BE" />
        </svg>
      ) : (
        <svg
          viewBox="1 1 65 20"
          className={cn("w-auto", isXs ? "h-2.5" : isMd ? "h-4" : "h-3")}
          aria-label="Diners Club"
        >
          <circle
            cx="11"
            cy="11"
            r="7.5"
            fill="none"
            stroke="#0079BE"
            strokeWidth="2.2"
          />
          <rect x="9.5" y="5.5" width="3" height="11" rx="1" fill="#0079BE" />
          <text
            x="22"
            y="15"
            fill="#0F172A"
            fontSize="10.5"
            fontWeight="800"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            Diners
          </text>
        </svg>
      )}
    </span>
  );
}
