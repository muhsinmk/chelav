"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, Pencil, Plus, Tags, Trash2, X } from "lucide-react";
import {
  addCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
} from "@/app/actions/finance";
import { getDefaultCategoryIconKey } from "@/lib/category-icons";
import type { CategoryItem, CategoryMasterType } from "@/types/finance";
import { CategoryIcon, CategoryIconPicker } from "./ui/category-icon";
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
import {
  getActionErrorMessage,
  isOfflineNow,
  SaveStatusNotice,
} from "./ui/save-status";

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
  const [newIcon, setNewIcon] = useState(() =>
    getDefaultCategoryIconKey("", "EXPENSE")
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingIcon, setEditingIcon] = useState("");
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
    if (!trimmed || isPending) return;
    if (isOfflineNow()) {
      setError(
        "You appear to be offline. Reconnect to the internet and try again."
      );
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        await addCategoryAction({
          type: activeType,
          name: trimmed,
          icon: newIcon,
        });
        setNewName("");
        setNewIcon(getDefaultCategoryIconKey("", activeType));
      } catch (err) {
        setError(getActionErrorMessage(err, "Could not add category."));
      }
    });
  };

  const handleSaveEdit = (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed || isPending) return;
    if (isOfflineNow()) {
      setError(
        "You appear to be offline. Reconnect to the internet and try again."
      );
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        await updateCategoryAction(id, { name: trimmed, icon: editingIcon });
        setEditingId(null);
        setEditingName("");
        setEditingIcon("");
      } catch (err) {
        setError(getActionErrorMessage(err, "Could not update category."));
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
                    setNewIcon(getDefaultCategoryIconKey("", t.key));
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
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <CategoryIconPicker value={newIcon} onChange={setNewIcon} />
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
            </div>
            <Button
              type="submit"
              loading={isPending}
              disabled={!newName.trim()}
              className="w-full shrink-0 sm:w-auto"
            >
              {!isPending && <Plus className="h-4 w-4" />}
              <span>{isPending ? "Saving..." : "Add Category"}</span>
            </Button>
          </form>
          <SaveStatusNotice
            className="mt-2.5"
            isPending={isPending}
            label="Saving category..."
            error={error}
          />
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
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {visibleCategories.map((cat) => {
            const isEditing = editingId === cat.id;
            return (
              <Card key={cat.id} className="p-4">
                {isEditing ? (
                  <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                    <CategoryIconPicker
                      value={editingIcon}
                      onChange={setEditingIcon}
                      compact
                    />
                    <Input
                      className="min-w-[120px] flex-1"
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
                          setEditingIcon("");
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="icon"
                      loading={isPending}
                      disabled={!editingName.trim()}
                      onClick={() => handleSaveEdit(cat.id)}
                      title="Save category"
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
                        setEditingIcon("");
                      }}
                      title="Cancel edit"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-foreground/[0.07] text-brand-400">
                        <CategoryIcon
                          categoryName={cat.name}
                          iconKey={cat.icon}
                          group={cat.type}
                          className="h-4 w-4"
                        />
                      </span>
                      <div className="min-w-0 space-y-1">
                        <p className="truncate text-sm font-medium">
                          {cat.name}
                        </p>
                        <Badge tone={cat.is_default ? "neutral" : "success"}>
                          {cat.is_default ? "Master Default" : "Custom"}
                        </Badge>
                      </div>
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
                          setEditingIcon(
                            cat.icon ||
                              getDefaultCategoryIconKey(cat.name, cat.type)
                          );
                        }}
                        title={`Edit ${cat.name}`}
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
