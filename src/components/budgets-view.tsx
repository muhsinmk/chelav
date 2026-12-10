"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, Pencil, PieChart, Plus, Trash2, X } from "lucide-react";
import {
  addCategoryAction,
  deleteRecordAction,
  upsertBudgetAction,
} from "@/app/actions/finance";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { getDefaultCategoryIconKey } from "@/lib/category-icons";
import { computeMonthlyBudgetProgress } from "@/lib/finance-logic";
import { formatCurrency } from "@/lib/utils";
import type { Budget, Transaction } from "@/types/finance";
import { useShell } from "./shell-context";
import { CategoryIcon, CategoryIconPicker } from "./ui/category-icon";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { PageHero, useCommonActions } from "./ui/page-hero";
import { BudgetsListSkeleton } from "./ui/page-skeletons";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  FieldLabel,
  Input,
  Select,
} from "./ui/primitives";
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

  const [showForm, setShowForm] = useState(budgets.length === 0);
  const [category, setCategory] = useState<string>(
    expenseMaster[0] ?? EXPENSE_CATEGORIES[0]
  );
  const [monthlyLimit, setMonthlyLimit] = useState("");
  const [statusFilter, setStatusFilter] = useState<BudgetFilter>("ALL");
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

  const totalLimit = progress.reduce((s, b) => s + b.monthlyLimit, 0);
  const totalSpent = progress.reduce((s, b) => s + b.spent, 0);
  const netRemaining = totalLimit - totalSpent;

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
      <PageHero
        label="Monthly budget remaining"
        value={netRemaining}
        note={`${progress.length} category budget(s) · This month`}
        stats={[
          { label: "Total limit", value: totalLimit, tone: "positive" },
          { label: "Spent this month", value: totalSpent, tone: "negative" },
        ]}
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

      {showForm && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>Set Monthly Category Budget</CardTitle>
            <button
              type="button"
              onClick={() => {
                setAddingCat((v) => !v);
                setCatError(null);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-400 hover:text-brand-300"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{addingCat ? "Close" : "Add category"}</span>
            </button>
          </CardHeader>
          <CardContent className="space-y-4">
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
                          setNewCatIcon(
                            getDefaultCategoryIconKey("", "EXPENSE")
                          );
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
              className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end"
            >
              <div>
                <FieldLabel>Category</FieldLabel>
                <Select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {category && !availableCategories.includes(category) && (
                    <option value={category}>{category}</option>
                  )}
                  {availableCategories.map((c) => (
                    <option key={c} value={c}>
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
                className="sm:col-span-3"
                isPending={isPending}
                label="Saving monthly budget..."
                error={formError}
              />
              <div className="flex gap-2">
                <Button type="submit" className="flex-1" loading={isPending}>
                  {isPending ? "Saving..." : "Save Budget"}
                </Button>
                {budgets.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => setShowForm(false)}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      )}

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
          {filtered.map((b) => (
            <Card key={b.id} className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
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
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      {b.remaining >= 0
                        ? `${formatCurrency(b.remaining)} left`
                        : `${formatCurrency(Math.abs(b.remaining))} over limit`}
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

              <div className="flex items-baseline justify-between text-xs tabular-nums">
                <span className="text-base font-bold text-foreground">
                  {formatCurrency(b.spent)}
                </span>
                <span className="text-muted-foreground">
                  of {formatCurrency(b.monthlyLimit)}
                </span>
              </div>

              <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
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
            </Card>
          ))}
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
