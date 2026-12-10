"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { BankLogo } from "./bank-logo";
import { PaymentModeIcon } from "./payment-mode-icon";
import { RentPlatformLogo } from "./rent-platform-logo";

interface SelectOption {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
  bankLogo?: string;
  bankHint?: string;
  bankKind?: "bank" | "card";
  paymentMode?: string;
  platformLogo?: string;
}

function renderOptionIcon(opt: SelectOption) {
  if (opt.platformLogo !== undefined) {
    if (!opt.platformLogo) return null;
    return <RentPlatformLogo platform={opt.platformLogo} size="xs" />;
  }
  if (opt.paymentMode !== undefined) {
    if (!opt.paymentMode) return null;
    return <PaymentModeIcon mode={opt.paymentMode} size="xs" />;
  }
  if (opt.bankLogo !== undefined || opt.bankHint !== undefined) {
    return (
      <BankLogo
        logoKey={opt.bankLogo}
        hint={opt.bankHint}
        kind={opt.bankKind ?? "bank"}
        size="xs"
      />
    );
  }
  return null;
}

function getNodeText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") {
    return "";
  }
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(getNodeText).join("");
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return getNodeText(node.props.children);
  }
  return "";
}

function extractOptions(children: React.ReactNode): SelectOption[] {
  const result: SelectOption[] = [];

  React.Children.forEach(children, (child) => {
    if (!child || typeof child === "boolean") return;
    if (Array.isArray(child)) {
      result.push(...extractOptions(child));
      return;
    }
    if (!React.isValidElement(child)) return;

    if (child.type === React.Fragment) {
      const props = child.props as { children?: React.ReactNode };
      result.push(...extractOptions(props.children));
      return;
    }

    if (child.type === "option") {
      const props =
        child.props as React.OptionHTMLAttributes<HTMLOptionElement> & {
          "data-bank-logo"?: string;
          "data-bank-hint"?: string;
          "data-bank-kind"?: "bank" | "card";
          "data-payment-mode"?: string;
          "data-platform-logo"?: string;
        };
      const label = props.children ?? "";
      const val =
        props.value !== undefined ? String(props.value) : getNodeText(label);
      result.push({
        value: val,
        label,
        disabled: Boolean(props.disabled),
        bankLogo: props["data-bank-logo"],
        bankHint: props["data-bank-hint"],
        bankKind: props["data-bank-kind"],
        paymentMode: props["data-payment-mode"],
        platformLogo: props["data-platform-logo"],
      });
    }
  });

  return result;
}

export interface SelectProps {
  value?: string | number | readonly string[];
  defaultValue?: string | number | readonly string[];
  onChange?: (event: React.ChangeEvent<HTMLSelectElement>) => void;
  children?: React.ReactNode;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  "aria-label"?: string;
}

export function Select({
  value,
  defaultValue,
  onChange,
  children,
  className,
  disabled = false,
  id,
  "aria-label": ariaLabel,
}: SelectProps) {
  const options = React.useMemo(() => extractOptions(children), [children]);
  const [internalValue, setInternalValue] = React.useState(
    defaultValue !== undefined ? String(defaultValue) : ""
  );
  const currentValue = value !== undefined ? String(value) : internalValue;

  const selectedOption =
    options.find((o) => o.value === currentValue) ?? options[0];

  const [open, setOpen] = React.useState(false);
  const [coords, setCoords] = React.useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);

  const listboxId = React.useId();
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);

  const computeCoords = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const width = Math.min(Math.max(rect.width, 160), window.innerWidth - 16);
    const left = Math.max(
      8,
      Math.min(rect.left, window.innerWidth - width - 8)
    );
    const maxHeight = Math.max(
      120,
      Math.min(240, openUp ? spaceAbove : spaceBelow)
    );

    if (openUp) {
      return {
        left,
        width,
        bottom: window.innerHeight - rect.top + 6,
        maxHeight,
      };
    }
    return {
      left,
      width,
      top: rect.bottom + 6,
      maxHeight,
    };
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const next = computeCoords();
      if (next) setCoords(next);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (
        menuRef.current &&
        e.target instanceof Node &&
        menuRef.current.contains(e.target)
      ) {
        return;
      }
      updatePosition();
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", onScroll, true);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, computeCoords]);

  const toggleOpen = () => {
    if (!open) {
      setCoords(computeCoords());
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  const handleSelect = (opt: SelectOption) => {
    if (opt.disabled) return;
    if (value === undefined) {
      setInternalValue(opt.value);
    }
    onChange?.({
      target: { value: opt.value },
      currentTarget: { value: opt.value },
    } as React.ChangeEvent<HTMLSelectElement>);
    setOpen(false);
  };

  return (
    <div className={cn("relative w-full", className)}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={toggleOpen}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-2xl border border-input bg-background/50 px-3 py-1.5 text-left text-sm shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
          open && "ring-2 ring-ring"
        )}
      >
        <span className="flex min-w-0 items-center gap-2 text-foreground">
          {selectedOption && renderOptionIcon(selectedOption)}
          <span className="truncate">
            {selectedOption ? selectedOption.label : "Select..."}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150",
            open && "rotate-180 text-foreground"
          )}
        />
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            style={{
              position: "fixed",
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              top: coords.top !== undefined ? `${coords.top}px` : undefined,
              bottom:
                coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
              maxHeight: `${coords.maxHeight}px`,
              zIndex: 9999,
            }}
            className="app-scroll space-y-0.5 overflow-y-auto overscroll-contain rounded-xl border border-border bg-card p-1.5 shadow-2xl"
          >
            {options.length === 0 ? (
              <div className="px-2.5 py-2 text-xs text-muted-foreground">
                No options
              </div>
            ) : (
              options.map((opt) => {
                const isSelected = opt.value === selectedOption?.value;
                return (
                  <button
                    key={`${opt.value}-${getNodeText(opt.label)}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onClick={() => handleSelect(opt)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors disabled:pointer-events-none disabled:opacity-40",
                      isSelected
                        ? "bg-brand-500/15 font-medium text-brand-600 dark:text-brand-300"
                        : "text-foreground hover:bg-accent/80"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {renderOptionIcon(opt)}
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-brand-500" />
                    )}
                  </button>
                );
              })
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
