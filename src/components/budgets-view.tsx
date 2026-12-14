"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Pencil,
  PieChart,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  addCategoryAction,
  deleteRecordAction,
  upsertBudgetAction,
} from "@/app/actions/finance";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { getDefaultCategoryIconKey } from "@/lib/category-icons";
import { computeMonthlyBudgetProgress } from "@/lib/finance-logic";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { Budget, Transaction } from "@/types/finance";
import { useShell } from "./shell-context";
import { CategoryIcon, CategoryIconPicker } from "./ui/category-icon";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { ActionPanel, useCommonActions } from "./ui/page-hero";
import { BudgetsListSkeleton } from "./ui/page-skeletons";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  Select,
} from "./ui/primitives";
import { ModalDialog } from "./ui/modal-dialog";
import { useOptionSwitchSkeleton } from "./ui/use-option-skeleton";
import {
  getActionErrorMessage,
  isOfflineNow,
  SaveStatusNotice,
} from "./ui/save-status";

type BudgetFilter = "ALL" | "OK" | "WARN" | "OVER";

const FILTER_TABS: Array<{ key: BudgetFilter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "OK", label: "On Track" },
  { key: "WARN", label: "Near Limit" },
  { key: "OVER", label: "Over Budget" },
];

export function BudgetsView({
  budgets,
  transactions,
}: {
  budgets: Budget[];
  transactions: Transaction[];
}) {
  const { categories: shellCategories } = useShell();
  const expenseMaster = useMemo(() => {
    const names = shellCategories
      .filter((c) => c.type === "EXPENSE")
      .map((c) => c.name);
    return names.length > 0 ? names : [...EXPENSE_CATEGORIES];
  }, [shellCategories]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(expenseMaster);
    set.add("Rent");
    for (const t of transactions) {
      if (t.category) set.add(t.category);
    }
    for (const b of budgets) {
      if (b.category) set.add(b.category);
    }
    return Array.from(set).sort();
  }, [expenseMaster, transactions, budgets]);

  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState<string>(
    expenseMaster[0] ?? EXPENSE_CATEGORIES[0]
  );
  const [monthlyLimit, setMonthlyLimit] = useState("");
  const [statusFilter, setStatusFilter] = useState<BudgetFilter>("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatIcon, setNewCatIcon] = useState(() =>
    getDefaultCategoryIconKey("", "EXPENSE")
  );
  const [catError, setCatError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    id: string;
    category: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { isSwitching, triggerSwitch } = useOptionSwitchSkeleton(150);

  const progress = useMemo(
    () => computeMonthlyBudgetProgress(budgets, transactions),
    [budgets, transactions]
  );

  const monthInsights = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const prefix = `${year}-${String(month).padStart(2, "0")}`;
    const daysInMonth = new Date(year, month, 0).getDate();
    const daysRemaining = Math.max(1, daysInMonth - now.getDate() + 1);
    const byCategory = new Map<string, Transaction[]>();

    for (const tx of transactions) {
      if (!tx.date.startsWith(prefix)) continue;
      if (tx.type !== "EXPENSE" && tx.type !== "RENT") continue;
      const key = tx.type === "RENT" ? "Rent" : tx.category;
      const list = byCategory.get(key) ?? [];
      list.push(tx);
      byCategory.set(key, list);
    }
    for (const list of byCategory.values()) {
      list.sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.created_at.localeCompare(a.created_at)
      );
    }
    return { daysRemaining, byCategory };
  }, [transactions]);

  const onTrackCount = progress.filter((b) => b.status === "OK").length;
  const warnCount = progress.filter((b) => b.status === "WARN").length;
  const overCount = progress.filter((b) => b.status === "OVER").length;
  const currentMonthLabel = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
  }).format(new Date());

  const filtered = useMemo(
    () =>
      statusFilter === "ALL"
        ? progress
        : progress.filter((b) => b.status === statusFilter),
    [progress, statusFilter]
  );

  const common = useCommonActions();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending) return;
    if (isOfflineNow()) {
      setFormError(
        "You appear to be offline. Reconnect to the internet and try again."
      );
      return;
    }
    setFormError(null);
    startTransition(async () => {
      try {
        await upsertBudgetAction({
          category,
          monthly_limit: Number(monthlyLimit),
        });
        setMonthlyLimit("");
        setShowForm(false);
      } catch (err) {
        setFormError(getActionErrorMessage(err, "Failed to save budget."));
      }
    });
  };

  return (
    <div className="space-y-6">
      <section className="w-full max-w-none space-y-4 lg:glass lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-center lg:gap-6 lg:space-y-0 lg:rounded-[26px] lg:p-6">
        <div className="min-w-0 space-y-3 text-center lg:text-left">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Category budgets · {currentMonthLabel}
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-[26px]">
              {progress.length === 0
                ? "No categories tracked"
                : `${progress.length} ${
                    progress.length === 1 ? "category" : "categories"
                  } tracked`}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Each category limit is tracked independently for the month.
            </p>
          </div>

          {progress.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2 lg:justify-start">
              <button
                type="button"
                onClick={() =>
                  triggerSwitch(() =>
                    setStatusFilter((prev) => (prev === "OK" ? "ALL" : "OK"))
                  )
                }
                className={`glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === "OK"
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                    : "text-foreground/85 hover:bg-accent/50"
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span className="tabular-nums">{onTrackCount} On track</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSwitch(() =>
                    setStatusFilter((prev) =>
                      prev === "WARN" ? "ALL" : "WARN"
                    )
                  )
                }
                className={`glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === "WARN"
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                    : "text-foreground/85 hover:bg-accent/50"
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                <span className="tabular-nums">{warnCount} Near limit</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSwitch(() =>
                    setStatusFilter((prev) =>
                      prev === "OVER" ? "ALL" : "OVER"
                    )
                  )
                }
                className={`glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === "OVER"
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-300"
                    : "text-foreground/85 hover:bg-accent/50"
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                <span className="tabular-nums">{overCount} Over budget</span>
              </button>
            </div>
          )}
        </div>

        <ActionPanel
          actions={[
            {
              label: "Add budget",
              icon: Plus,
              primary: true,
              onClick: () => setShowForm((v) => !v),
            },
            common.expense,
            common.income,
            common.more,
          ]}
        />
      </section>

      <ModalDialog
        open={showForm}
        onClose={() => {
          if (!isPending) setShowForm(false);
        }}
        disabled={isPending}
        size="md"
        eyebrow="Monthly Limit"
        title="Set Monthly Category Budget"
        headerExtra={
          <button
            type="button"
            onClick={() => {
              setAddingCat((v) => !v);
              setCatError(null);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-secondary/60 px-2.5 py-1 text-xs font-medium text-brand-400 transition-colors hover:bg-accent"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{addingCat ? "Close" : "Add category"}</span>
          </button>
        }
      >
        <div className="space-y-4">
          {addingCat && (
            <div className="space-y-1.5 rounded-2xl border border-border/70 bg-background/40 p-3">
              <div className="flex items-center gap-2">
                <CategoryIconPicker
                  value={newCatIcon}
                  onChange={setNewCatIcon}
                  compact
                />
                <Input
                  placeholder="New expense category name"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  maxLength={60}
                />
                <Button
                  type="button"
                  size="icon"
                  disabled={isPending || !newCatName.trim()}
                  onClick={() => {
                    const trimmed = newCatName.trim();
                    if (!trimmed) return;
                    setCatError(null);
                    startTransition(async () => {
                      try {
                        const res = await addCategoryAction({
                          type: "EXPENSE",
                          name: trimmed,
                          icon: newCatIcon,
                        });
                        setCategory(res.category.name);
                        setNewCatName("");
                        setNewCatIcon(getDefaultCategoryIconKey("", "EXPENSE"));
                        setAddingCat(false);
                      } catch (err) {
                        setCatError(
                          err instanceof Error
                            ? err.message
                            : "Could not add category."
                        );
                      }
                    });
                  }}
                  title="Save category"
                >
                  <Check className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={() => {
                    setAddingCat(false);
                    setCatError(null);
                  }}
                  title="Cancel"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              {catError && (
                <p className="text-xs text-destructive">{catError}</p>
              )}
            </div>
          )}

          <form
            onSubmit={handleSave}
            className="grid grid-cols-1 gap-3.5 sm:grid-cols-2"
          >
            <div>
              <FieldLabel>Category</FieldLabel>
              <Select
                aria-label="Select Category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {category && !availableCategories.includes(category) && (
                  <option
                    value={category}
                    data-category-icon={category}
                    data-category-group="EXPENSE"
                  >
                    {category}
                  </option>
                )}
                {availableCategories.map((c) => (
                  <option
                    key={c}
                    value={c}
                    data-category-icon={c}
                    data-category-group="EXPENSE"
                  >
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel>Monthly Limit</FieldLabel>
              <Input
                type="number"
                step="0.01"
                min="1"
                placeholder="0.00"
                value={monthlyLimit}
                onChange={(e) => setMonthlyLimit(e.target.value)}
                required
              />
            </div>
            <SaveStatusNotice
              className="sm:col-span-2"
              isPending={isPending}
              label="Saving monthly budget..."
              error={formError}
            />
            <div className="flex justify-end gap-2 border-t border-border/60 pt-3 sm:col-span-2">
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => setShowForm(false)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={isPending}>
                {isPending ? "Saving..." : "Save Budget"}
              </Button>
            </div>
          </form>
        </div>
      </ModalDialog>

      {progress.length > 0 && (
        <div className="flex justify-center">
          <div
            role="tablist"
            aria-label="Filter budgets by status"
            className="app-scroll glass inline-flex max-w-full gap-1 overflow-x-auto rounded-full p-1"
          >
            {FILTER_TABS.map((tab) => {
              const count =
                tab.key === "ALL"
                  ? progress.length
                  : progress.filter((b) => b.status === tab.key).length;
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (tab.key !== statusFilter) {
                      triggerSwitch(() => setStatusFilter(tab.key));
                    }
                  }}
                  className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                    active
                      ? "btn-red"
                      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isSwitching ? (
        <BudgetsListSkeleton />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<PieChart className="h-6 w-6" />}
          title={
            progress.length === 0
              ? "No monthly budgets configured yet"
              : "No budgets match this filter"
          }
          description={
            progress.length === 0
              ? "Set monthly category caps to track utilization and catch overspending early."
              : "Switch back to All or adjust your category spending limits."
          }
          action={
            progress.length === 0 ? (
              <Button size="sm" onClick={() => setShowForm(true)}>
                <Plus className="h-4 w-4" /> Set first budget
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((b) => {
            const catTxs = monthInsights.byCategory.get(b.category) ?? [];
            const recentTxs = catTxs.slice(0, 2);
            const dailyAllowance =
              b.remaining > 0 ? b.remaining / monthInsights.daysRemaining : 0;
            const expanded = expandedId === b.id;

            return (
              <Card key={b.id} className="space-y-2.5 p-4">
                {/* Row 1: Category Icon + Name + % Badge + Actions */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-foreground/[0.07] text-brand-400">
                      <CategoryIcon
                        categoryName={b.category}
                        group="EXPENSE"
                        className="h-4 w-4"
                      />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold">
                        {b.category}
                      </h3>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {catTxs.length === 0
                          ? "No expenses this month"
                          : `${catTxs.length} spend${
                              catTxs.length === 1 ? "" : "s"
                            } · ${
                              b.remaining > 0
                                ? `~${formatCurrency(dailyAllowance)}/day left`
                                : b.remaining === 0
                                  ? "Limit reached"
                                  : "Over limit"
                            }`}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Badge
                      tone={
                        b.status === "OVER"
                          ? "danger"
                          : b.status === "WARN"
                            ? "warning"
                            : "success"
                      }
                    >
                      {b.utilizationPct.toFixed(0)}%
                    </Badge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={isPending}
                      onClick={() => {
                        setCategory(b.category);
                        setMonthlyLimit(String(b.monthlyLimit));
                        setShowForm(true);
                      }}
                      title={`Edit ${b.category} budget`}
                      className="h-7 w-7"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={isPending}
                      onClick={() =>
                        setPendingDelete({ id: b.id, category: b.category })
                      }
                      title={`Delete ${b.category} budget`}
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Row 2: Clean Remaining vs Spent / Limit */}
                <div className="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
                  <span
                    className={`text-base font-bold ${
                      b.status === "OVER"
                        ? "text-rose-500 dark:text-rose-400"
                        : b.status === "WARN"
                          ? "text-amber-500 dark:text-amber-400"
                          : "text-foreground"
                    }`}
                  >
                    {b.remaining >= 0
                      ? `${formatCurrency(b.remaining)} left`
                      : `${formatCurrency(Math.abs(b.remaining))} over`}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    <strong className="font-semibold text-foreground/90">
                      {formatCurrency(b.spent)}
                    </strong>{" "}
                    / {formatCurrency(b.monthlyLimit)}
                  </span>
                </div>

                {/* Row 3: Slim Progress Bar + Optional Details Expand */}
                <div className="space-y-1.5">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={`h-full rounded-full transition-all ${
                        b.status === "OVER"
                          ? "bg-rose-500"
                          : b.status === "WARN"
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                      style={{ width: `${Math.min(100, b.utilizationPct)}%` }}
                    />
                  </div>
                  {catTxs.length > 0 && (
                    <div className="flex items-center justify-between pt-0.5 text-[11px]">
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setExpandedId(expanded ? null : b.id)}
                        className="inline-flex items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
                      >
                        <span>
                          {expanded
                            ? "Hide recent"
                            : `Recent (${catTxs.length})`}
                        </span>
                        <ChevronDown
                          className={`h-3 w-3 transition-transform duration-150 ${
                            expanded ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      <Link
                        href={`/transactions/history?category=${encodeURIComponent(b.category)}`}
                        className="inline-flex items-center gap-1 font-medium text-brand-400 hover:text-brand-300"
                      >
                        <span>History</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  )}
                </div>

                {/* Expandable Recent Expenses Drawer */}
                {expanded && recentTxs.length > 0 && (
                  <ul className="space-y-1.5 rounded-xl bg-foreground/[0.04] px-3 py-2 text-xs">
                    {recentTxs.map((tx) => (
                      <li
                        key={tx.id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="min-w-0 truncate text-foreground/85">
                          {tx.notes || tx.category}
                        </span>
                        <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                          {formatDate(tx.date)} ·{" "}
                          <strong className="font-semibold text-foreground">
                            {formatCurrency(tx.amount)}
                          </strong>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {pendingDelete && (
        <ConfirmDialog
          open
          title={`Delete "${pendingDelete.category}" budget?`}
          description="This monthly spending limit will be removed."
          isPending={isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const target = pendingDelete;
            startTransition(async () => {
              await deleteRecordAction("Budgets", target.id);
              setPendingDelete(null);
            });
          }}
        />
      )}
    </div>
  );
}
