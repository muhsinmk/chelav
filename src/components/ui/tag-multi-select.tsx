"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Plus, Search, Tag, X } from "lucide-react";
import { TRANSACTION_TAGS } from "@/lib/constants";
import { cn } from "@/lib/utils";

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
  const [coords, setCoords] = React.useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);

  const triggerRef = React.useRef<HTMLDivElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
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

  const computeCoords = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const width = Math.min(Math.max(rect.width, 220), window.innerWidth - 16);
    const left = Math.max(
      8,
      Math.min(rect.left, window.innerWidth - width - 8)
    );
    const maxHeight = Math.max(
      140,
      Math.min(260, openUp ? spaceAbove : spaceBelow)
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
      setSearch("");
      setCoords(computeCoords());
      setOpen(true);
      requestAnimationFrame(() => searchInputRef.current?.focus());
    } else {
      setOpen(false);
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
        ref={triggerRef}
        role="button"
        tabIndex={0}
        onClick={toggleOpen}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggleOpen();
          }
        }}
        className={cn(
          "flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-input bg-background/80 px-2.5 py-1.5 text-sm shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          open && "ring-2 ring-ring"
        )}
      >
        <div className="flex flex-1 flex-wrap items-center gap-1.5 min-w-0">
          {selected.length === 0 ? (
            <span className="flex items-center gap-1.5 px-0.5 text-muted-foreground">
              <Tag className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{placeholder}</span>
            </span>
          ) : (
            selected.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/15 px-2 py-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-300"
              >
                <span className="max-w-[110px] truncate">{tag}</span>
                <button
                  type="button"
                  aria-label={`Remove ${tag}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleTag(tag);
                  }}
                  className="rounded hover:bg-indigo-500/25 p-0.5"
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
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              top: coords.top !== undefined ? `${coords.top}px` : undefined,
              bottom:
                coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
              zIndex: 9999,
            }}
            className="rounded-xl border border-border bg-card p-1.5 shadow-2xl"
          >
            <div className="mb-1.5 border-b border-border/70 px-0.5 pb-1.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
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
                  placeholder="Search or create tag..."
                  className="flex h-8 w-full rounded-lg border border-input bg-background/90 pl-8 pr-2.5 text-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>

            <div
              style={{ maxHeight: `${Math.max(110, coords.maxHeight - 84)}px` }}
              className="app-scroll space-y-0.5 overflow-y-auto overscroll-contain pr-0.5"
            >
              {canCreateCustom && (
                <button
                  type="button"
                  onClick={addCustomTag}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-indigo-600 hover:bg-indigo-500/10 dark:text-indigo-400"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    Add &ldquo;{cleanSearch}&rdquo;
                  </span>
                </button>
              )}

              {filteredOptions.length === 0 && !canCreateCustom ? (
                <p className="px-2.5 py-2.5 text-center text-xs text-muted-foreground">
                  No matching tags
                </p>
              ) : (
                filteredOptions.map((tag) => {
                  const isSelected = selectedKeys.has(tag.toLowerCase());
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors",
                        isSelected
                          ? "bg-indigo-500/15 font-medium text-indigo-600 dark:text-indigo-300"
                          : "text-foreground hover:bg-accent/80"
                      )}
                    >
                      <span className="truncate">{tag}</span>
                      <span
                        className={cn(
                          "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                          isSelected
                            ? "border-indigo-500 bg-indigo-600 text-white"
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

            {selected.length > 0 && (
              <div className="mt-1.5 flex items-center justify-between border-t border-border/70 px-2 pt-2 text-[11px]">
                <span className="text-muted-foreground">
                  {selected.length} selected
                </span>
                <button
                  type="button"
                  onClick={() => onChange("")}
                  className="font-medium text-muted-foreground hover:text-foreground"
                >
                  Clear all
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
