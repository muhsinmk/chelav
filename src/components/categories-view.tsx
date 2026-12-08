"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, Pencil, Plus, Tags, Trash2, X } from "lucide-react";
import {
  addCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
} from "@/app/actions/finance";
import type { CategoryItem, CategoryMasterType } from "@/types/finance";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { CategoriesGridSkeleton } from "./ui/page-skeletons";
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
} from "./ui/primitives";
import { useOptionSwitchSkeleton } from "./ui/use-option-skeleton";

const TYPE_TABS: Array<{
  key: CategoryMasterType;
  label: string;
  hint: string;
}> = [
  { key: "EXPENSE", label: "Expense", hint: "Food, bills, travel & budgets" },
  { key: "INCOME", label: "Income", hint: "Salary, freelance & cashback" },
  {
    key: "TRANSFER",
    label: "Transfer",
    hint: "Self transfers & bill payments",
  },
];

export function CategoriesView({ categories }: { categories: CategoryItem[] }) {
  const [activeType, setActiveType] = useState<CategoryMasterType>("EXPENSE");
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [pendingDelete, setPendingDelete] = useState<CategoryItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { isSwitching, triggerSwitch } = useOptionSwitchSkeleton(150);

  const visibleCategories = useMemo(
    () => categories.filter((c) => c.type === activeType),
    [categories, activeType]
  );

  const activeMeta =
    TYPE_TABS.find((t) => t.key === activeType) ?? TYPE_TABS[0];

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setError(null);
    startTransition(async () => {
      try {
        await addCategoryAction({ type: activeType, name: trimmed });
        setNewName("");
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not add category."
        );
      }
    });
  };

  const handleSaveEdit = (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;
    setError(null);
    startTransition(async () => {
      try {
        await updateCategoryAction(id, { name: trimmed });
        setEditingId(null);
        setEditingName("");
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not update category."
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center gap-2">
        <div
          role="tablist"
          aria-label="Category type"
          className="glass inline-flex gap-1 rounded-full p-1"
        >
          {TYPE_TABS.map((t) => {
            const count = categories.filter((c) => c.type === t.key).length;
            const active = activeType === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (t.key !== activeType) {
                    setEditingId(null);
                    setError(null);
                    triggerSwitch(() => setActiveType(t.key));
                  }
                }}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                  active
                    ? "btn-red"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                }`}
              >
                {t.label} ({count})
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">{activeMeta.hint}</p>
      </div>

      <Card>
        <CardContent className="p-4">
          <form
            onSubmit={handleAdd}
            className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
          >
            <Input
              placeholder={`Add extra ${activeMeta.label.toLowerCase()} category (e.g. ${
                activeType === "EXPENSE"
                  ? "Pet Care, Home Office"
                  : activeType === "INCOME"
                    ? "Consulting, Rental Income"
                    : "Brokerage Sweep"
              })`}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={60}
              required
            />
            <Button
              type="submit"
              disabled={isPending || !newName.trim()}
              className="shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Add Category</span>
            </Button>
          </form>
          {error && (
            <p className="mt-2.5 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}
        </CardContent>
      </Card>

      {isSwitching ? (
        <CategoriesGridSkeleton />
      ) : visibleCategories.length === 0 ? (
        <EmptyState
          icon={<Tags className="h-6 w-6" />}
          title={`No ${activeMeta.label.toLowerCase()} categories yet`}
          description="Add a category above to use it across Quick Add, Transactions, and Budgets."
        />
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleCategories.map((cat) => {
            const isEditing = editingId === cat.id;
            return (
              <Card key={cat.id} className="p-4">
                {isEditing ? (
                  <div className="flex items-center gap-2">
                    <Input
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      maxLength={60}
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSaveEdit(cat.id);
                        } else if (e.key === "Escape") {
                          setEditingId(null);
                          setEditingName("");
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="icon"
                      disabled={isPending || !editingName.trim()}
                      onClick={() => handleSaveEdit(cat.id)}
                      title="Save category name"
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => {
                        setEditingId(null);
                        setEditingName("");
                      }}
                      title="Cancel edit"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-sm font-medium">{cat.name}</p>
                      <Badge tone={cat.is_default ? "neutral" : "success"}>
                        {cat.is_default ? "Master Default" : "Custom"}
                      </Badge>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isPending}
                        onClick={() => {
                          setError(null);
                          setEditingId(cat.id);
                          setEditingName(cat.name);
                        }}
                        title={`Rename ${cat.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isPending}
                        onClick={() => setPendingDelete(cat)}
                        title={`Delete ${cat.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {pendingDelete && (
        <ConfirmDialog
          open
          title={`Delete category "${pendingDelete.name}"?`}
          description="Existing transactions will keep their category label, and this category will be removed from dropdown options."
          isPending={isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const target = pendingDelete;
            startTransition(async () => {
              await deleteCategoryAction(target.id);
              setPendingDelete(null);
            });
          }}
        />
      )}
    </div>
  );
}
