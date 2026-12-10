import { cn, getCurrencyDisplayParts, getCurrencySymbol } from "@/lib/utils";

export function CurrencySymbol({ className }: { className?: string }) {
  return <span className={className}>{getCurrencySymbol()}</span>;
}

export function CurrencyAmount({
  value,
  variant = "inline",
  prefix,
  fixedDecimals,
  masked = false,
  maskText = "••••••",
  symbolClassName,
  fractionClassName,
  className,
}: {
  value: number;
  variant?: "inline" | "hero";
  prefix?: string;
  fixedDecimals?: boolean;
  masked?: boolean;
  maskText?: string;
  symbolClassName?: string;
  fractionClassName?: string;
  className?: string;
}) {
  if (masked) {
    return <span className={cn("tabular-nums", className)}>{maskText}</span>;
  }

  const useFixedDecimals = fixedDecimals ?? variant === "hero";
  const parts = getCurrencyDisplayParts(value, {
    fixedDecimals: useFixedDecimals,
  });
  const sign = prefix !== undefined ? prefix : parts.isNegative ? "−" : "";

  return (
    <span className={cn("tabular-nums", className)}>
      {sign}
      <span className={symbolClassName}>{parts.symbol}</span>
      {parts.whole}
      {parts.fraction && (
        <span
          className={cn(
            variant === "hero" && "text-foreground/25",
            fractionClassName
          )}
        >
          {parts.fraction}
        </span>
      )}
    </span>
  );
}
