import { useId } from "react";
import { cn } from "@/lib/utils";

/** Chelav mark: a bold "C" holding a coin. */
export function LogoMark({
  className,
  animated = false,
}: {
  className?: string;
  animated?: boolean;
}) {
  const id = useId();
  return (
    <svg
      viewBox="0 0 512 512"
      aria-hidden="true"
      className={cn("h-9 w-9 shrink-0", className)}
    >
      <defs>
        <linearGradient id={id} x1="1" y1="0" x2="0.15" y2="1">
          <stop offset="0" stopColor="#ff9a1f" />
          <stop offset="0.38" stopColor="#ff3b30" />
          <stop offset="0.72" stopColor="#d9122f" />
          <stop offset="1" stopColor="#4a0613" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="132" fill={`url(#${id})`} />
      <LogoGlyph animated={animated} />
    </svg>
  );
}

/** The white glyph on its own, for use on coloured backgrounds. */
export function LogoGlyph({ animated = false }: { animated?: boolean }) {
  return (
    <>
      <path
        d="M340.8 171.2A120 120 0 1 0 340.8 340.8"
        fill="none"
        stroke="#fff"
        strokeWidth="58"
        strokeLinecap="round"
        className={animated ? "logo-c-draw" : undefined}
      />
      <circle
        cx="314"
        cy="256"
        r="40"
        fill="#fff"
        className={animated ? "logo-coin-pop" : undefined}
      />
    </>
  );
}
