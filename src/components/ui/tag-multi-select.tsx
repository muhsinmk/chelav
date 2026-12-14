"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Plus, Search, Tag, X } from "lucide-react";
import { TRANSACTION_TAGS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { Button, Input } from "./primitives";

function parseTagList(raw: string): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const part of raw.split(",")) {
    const clean = part.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(clean);
  }
  return list;
}

export function TagMultiSelect({
  value,
  onChange,
  options = [...TRANSACTION_TAGS],
  placeholder = "Select or add tags...",
  className,
}: {
  value: string;
  onChange: (nextValue: string) => void;
  options?: string[];
  placeholder?: string;
  className?: string;
}) {
  const selected = React.useMemo(() => parseTagList(value), [value]);
  const selectedKeys = React.useMemo(
    () => new Set(selected.map((t) => t.toLowerCase())),
    [selected]
  );

  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const allOptions = React.useMemo(() => {
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const item of [...selected, ...options]) {
      const clean = item.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(clean);
    }
    return merged;
  }, [options, selected]);

  const filteredOptions = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allOptions;
    return allOptions.filter((t) => t.toLowerCase().includes(q));
  }, [allOptions, search]);

  const cleanSearch = search.trim().replace(/,/g, "");
  const canCreateCustom =
    cleanSearch.length > 0 &&
    !allOptions.some((t) => t.toLowerCase() === cleanSearch.toLowerCase());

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

  const openPicker = () => {
    setSearch("");
    setOpen(true);
    // Avoid popping open the soft keyboard automatically on touch devices
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(pointer: fine)").matches
    ) {
      requestAnimationFrame(() =>
        searchInputRef.current?.focus({ preventScroll: true })
      );
    }
  };

  const toggleTag = (tag: string) => {
    const key = tag.toLowerCase();
    const next = selectedKeys.has(key)
      ? selected.filter((t) => t.toLowerCase() !== key)
      : [...selected, tag];
    onChange(next.join(", "));
  };

  const addCustomTag = () => {
    if (!cleanSearch) return;
    if (!selectedKeys.has(cleanSearch.toLowerCase())) {
      onChange([...selected, cleanSearch].join(", "));
    }
    setSearch("");
  };

  return (
    <div className={cn("relative w-full", className)}>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={openPicker}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openPicker();
          }
        }}
        className={cn(
          "flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-2xl border border-input bg-background/50 px-2.5 py-1.5 text-sm shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          open && "ring-2 ring-ring"
        )}
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {selected.length === 0 ? (
            <span className="flex items-center gap-1.5 px-0.5 text-muted-foreground">
              <Tag className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{placeholder}</span>
            </span>
          ) : (
            selected.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-lg bg-brand-500/15 px-2 py-0.5 text-xs font-medium text-brand-600 dark:text-brand-300"
              >
                <span className="max-w-[110px] truncate">#{tag}</span>
                <button
                  type="button"
                  aria-label={`Remove ${tag}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleTag(tag);
                  }}
                  className="rounded p-0.5 hover:bg-brand-500/25"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))
          )}
        </div>

        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150",
            open && "rotate-180 text-foreground"
          )}
        />
      </div>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Select Tags"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[75] flex items-end justify-center bg-black/70 p-0 pt-[env(safe-area-inset-top)] backdrop-blur-sm sm:items-center sm:p-4"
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
                <div>
                  <h3 className="text-sm font-semibold tracking-tight text-foreground">
                    Select Tags
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    {selected.length === 0
                      ? "Tap one or more tags below or create a custom tag"
                      : `${selected.length} tag${selected.length === 1 ? "" : "s"} selected`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close tag selector"
                  className="rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-3 flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    ref={searchInputRef}
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (canCreateCustom) {
                          addCustomTag();
                        } else if (filteredOptions.length === 1) {
                          toggleTag(filteredOptions[0]);
                        }
                      }
                    }}
                    placeholder="Search or create custom tag..."
                    className="pl-9"
                  />
                </div>
                {canCreateCustom && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={addCustomTag}
                    className="shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                )}
              </div>

              <div className="app-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
                {canCreateCustom && (
                  <button
                    type="button"
                    onClick={addCustomTag}
                    className="mb-2.5 flex min-h-11 w-full items-center gap-2 rounded-2xl border border-brand-500/35 bg-brand-500/10 px-3.5 py-2.5 text-left text-xs font-semibold text-brand-500 hover:bg-brand-500/15"
                  >
                    <Plus className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      Create &amp; select &ldquo;#{cleanSearch}&rdquo;
                    </span>
                  </button>
                )}

                {filteredOptions.length === 0 && !canCreateCustom ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No matching tags
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {filteredOptions.map((tag) => {
                      const isSelected = selectedKeys.has(tag.toLowerCase());
                      return (
                        <button
                          key={tag}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => toggleTag(tag)}
                          className={cn(
                            "flex min-h-11 items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left text-xs font-medium transition-all active:scale-[0.98]",
                            isSelected
                              ? "border-brand-500/60 bg-brand-500/15 text-brand-600 shadow-sm dark:text-brand-300"
                              : "border-border/70 bg-background/50 text-foreground hover:bg-accent/70"
                          )}
                        >
                          <span className="truncate">#{tag}</span>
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
                    })}
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/70 pt-3">
                {selected.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => onChange("")}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    Clear all ({selected.length})
                  </button>
                ) : (
                  <span className="text-[11px] text-muted-foreground">
                    Optional tags help group expenses
                  </span>
                )}
                <Button type="button" size="sm" onClick={() => setOpen(false)}>
                  Done
                </Button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
