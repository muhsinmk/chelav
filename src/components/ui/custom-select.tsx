"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CategoryMasterType, TransactionType } from "@/types/finance";
import { BankLogo } from "./bank-logo";
import { CategoryIcon } from "./category-icon";
import { PaymentModeIcon } from "./payment-mode-icon";
import { RentPlatformLogo } from "./rent-platform-logo";

interface SelectOption {
  value: string;
  label: React.ReactNode;
  textLabel: string;
  disabled?: boolean;
  bankLogo?: string;
  bankHint?: string;
  bankKind?: "bank" | "card";
  paymentMode?: string;
  platformLogo?: string;
  categoryIcon?: string;
  categoryGroup?: CategoryMasterType | TransactionType;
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
  if (opt.categoryIcon !== undefined) {
    if (!opt.categoryIcon) return null;
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border border-border/70 bg-background/70 text-brand-400">
        <CategoryIcon
          categoryName={opt.categoryIcon}
          group={opt.categoryGroup}
          className="h-3.5 w-3.5"
        />
      </span>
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
          "data-category-icon"?: string;
          "data-category-group"?: CategoryMasterType | TransactionType;
        };
      const label = props.children ?? "";
      const textLabel = getNodeText(label).trim();
      const val = props.value !== undefined ? String(props.value) : textLabel;
      result.push({
        value: val,
        label,
        textLabel,
        disabled: Boolean(props.disabled),
        bankLogo: props["data-bank-logo"],
        bankHint: props["data-bank-hint"],
        bankKind: props["data-bank-kind"],
        paymentMode: props["data-payment-mode"],
        platformLogo: props["data-platform-logo"],
        categoryIcon: props["data-category-icon"],
        categoryGroup: props["data-category-group"],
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
  title?: string;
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
  title,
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
  const [search, setSearch] = React.useState("");
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const showSearch = options.length > 6;
  const filteredOptions = React.useMemo(() => {
    if (!showSearch) return options;
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.textLabel.toLowerCase().includes(q));
  }, [options, search, showSearch]);

  const modalTitle = React.useMemo(() => {
    if (title) return title;
    if (ariaLabel) return ariaLabel;
    const first = options[0];
    if (
      first &&
      first.value === "" &&
      /^(select|choose)\b/i.test(first.textLabel)
    ) {
      return first.textLabel;
    }
    return "Select Option";
  }, [title, ariaLabel, options]);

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
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  const openSheet = () => {
    if (disabled) return;
    setSearch("");
    setOpen(true);
    if (
      options.length > 6 &&
      typeof window !== "undefined" &&
      window.matchMedia?.("(pointer: fine)").matches
    ) {
      requestAnimationFrame(() =>
        searchInputRef.current?.focus({ preventScroll: true })
      );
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
        id={id}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={openSheet}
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
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={modalTitle}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 p-0 pt-[env(safe-area-inset-top)] backdrop-blur-sm sm:items-center sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="sheet nav-view-enter flex max-h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)] w-full flex-col rounded-t-[28px] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-4 shadow-2xl sm:max-h-[85dvh] sm:max-w-md sm:rounded-[28px] sm:p-5 sm:pb-5"
            >
              <div
                aria-hidden="true"
                className="mx-auto mb-3 h-1 w-10 rounded-full bg-border sm:hidden"
              />

              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold tracking-tight text-foreground">
                    {modalTitle}
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Tap an option below to select
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close selector"
                  className="rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {showSearch && (
                <div className="relative mb-3">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const firstEnabled = filteredOptions.find(
                          (o) => !o.disabled
                        );
                        if (firstEnabled) handleSelect(firstEnabled);
                      }
                    }}
                    placeholder="Search options..."
                    className="flex h-10 w-full rounded-2xl border border-input bg-background/50 pl-9 pr-3 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
              )}

              <div
                role="listbox"
                aria-label={modalTitle}
                className="app-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain pr-1"
              >
                {filteredOptions.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No matching options
                  </p>
                ) : (
                  filteredOptions.map((opt) => {
                    const isSelected = opt.value === selectedOption?.value;
                    return (
                      <button
                        key={`${opt.value}-${opt.textLabel}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={opt.disabled}
                        onClick={() => handleSelect(opt)}
                        className={cn(
                          "flex min-h-11 w-full items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left text-xs font-medium transition-all active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40",
                          isSelected
                            ? "border-brand-500/60 bg-brand-500/15 text-brand-600 shadow-sm dark:text-brand-300"
                            : "border-border/70 bg-background/50 text-foreground hover:bg-accent/70"
                        )}
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-2.5">
                          {renderOptionIcon(opt)}
                          <span className="break-words">{opt.label}</span>
                        </span>
                        <span
                          className={cn(
                            "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors",
                            isSelected
                              ? "border-brand-500 bg-brand-600 text-white"
                              : "border-border/90 bg-background/60"
                          )}
                        >
                          {isSelected && <Check className="h-2.5 w-2.5" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
