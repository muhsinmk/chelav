"use client";

import { useState, useTransition } from "react";
import {
  ArrowDownToLine,
  ArrowRightLeft,
  ArrowUpFromLine,
  Building2,
  Calculator,
  Check,
  CreditCard as CardIcon,
  House,
  Plus,
} from "lucide-react";
import {
  addCategoryAction,
  updateTransactionAction,
} from "@/app/actions/finance";
import { getDefaultCategoryIconKey } from "@/lib/category-icons";
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  TRANSFER_CATEGORIES,
} from "@/lib/constants";
import {
  calculateRentBreakdown,
  getPrimaryCreditCard,
  getPrimaryDebitAccount,
  getSecondaryDebitAccount,
} from "@/lib/finance-logic";
import { evaluateAmountExpression } from "@/lib/math-eval";
import { formatCurrency, todayISO } from "@/lib/utils";
import { RENT_PLATFORM_PRESETS } from "@/lib/rent-platforms";
import type {
  CategoryItem,
  CategoryMasterType,
  CreditCard,
  DebitAccount,
  PaymentMode,
  Transaction,
  TransactionType,
} from "@/types/finance";
import { useOfflineSync } from "./offline-sync";
import { useOnlineStatus } from "./pwa-register";
import { useShell } from "./shell-context";
import { AmountInputWithCalculator } from "./ui/amount-calculator";
import { CategoryIcon, CategoryIconPicker } from "./ui/category-icon";
import { DatePicker } from "./ui/date-picker";
import { ModalDialog } from "./ui/modal-dialog";
import { Button, Input, Select, Skeleton } from "./ui/primitives";
import { TagMultiSelect } from "./ui/tag-multi-select";
import {
  getActionErrorMessage,
  isOfflineNow,
  SaveStatusNotice,
} from "./ui/save-status";
import { useOptionSwitchSkeleton } from "./ui/use-option-skeleton";
import { TransactionSuccess, type SavedSummary } from "./transaction-success";

function getInitialAccountId(
  type: TransactionType,
  paymentMode: PaymentMode,
  creditCards: CreditCard[],
  debitAccounts: DebitAccount[]
) {
  const primaryDebitId = getPrimaryDebitAccount(debitAccounts)?.id || "";
  const primaryCardId = getPrimaryCreditCard(creditCards)?.id || "";
  if (type === "TRANSFER") return primaryDebitId;
  if (paymentMode === "CREDIT_CARD") return primaryCardId;
  if (paymentMode === "CASH") return "";
  return primaryDebitId;
}

const WIFE_CASH_DESTINATION = "__WIFE_CASH__";

export function TransactionFormModal({
  open,
  onClose,
  creditCards,
  debitAccounts,
  initialTx,
  initialType,
}: {
  open: boolean;
  onClose: () => void;
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
  initialTx?: Transaction | null;
  initialType?: TransactionType;
}) {
  const [isPending, startTransition] = useTransition();
  const [isSavingCategory, startCategoryTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const { saveOrQueueTransaction } = useOfflineSync();
  const online = useOnlineStatus();
  const { isSwitching, triggerSwitch } = useOptionSwitchSkeleton(140);
  const { categories: shellCategories } = useShell();
  const [localAddedCategories, setLocalAddedCategories] = useState<
    CategoryItem[]
  >([]);
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryIcon, setNewCategoryIcon] = useState(() =>
    getDefaultCategoryIconKey("", "EXPENSE")
  );
  const [categoryError, setCategoryError] = useState<string | null>(null);

  const getMasterList = (group: CategoryMasterType) => {
    const combined = [...shellCategories, ...localAddedCategories];
    const fromMaster = combined
      .filter((c) => c.type === group)
      .map((c) => c.name);
    const unique = Array.from(new Set(fromMaster));
    if (unique.length > 0) return unique;
    if (group === "INCOME") return [...INCOME_CATEGORIES];
    if (group === "TRANSFER") return [...TRANSFER_CATEGORIES];
    return [...EXPENSE_CATEGORIES];
  };

  const defaultType: TransactionType =
    initialTx?.type ?? initialType ?? "EXPENSE";
  const defaultMode: PaymentMode =
    initialTx?.payment_mode ??
    (defaultType === "INCOME" || defaultType === "TRANSFER"
      ? "BANK_TRANSFER"
      : defaultType === "RENT"
        ? "CREDIT_CARD"
        : creditCards.length > 0
          ? "CREDIT_CARD"
          : debitAccounts.length > 0
            ? "UPI"
            : "CASH");
  const primaryDebitId = getPrimaryDebitAccount(debitAccounts)?.id || "";
  const primaryCardId = getPrimaryCreditCard(creditCards)?.id || "";
  const secondaryDebitId =
    getSecondaryDebitAccount(debitAccounts, primaryDebitId)?.id || "";
  const [saved, setSaved] = useState<SavedSummary | null>(null);

  const [type, setType] = useState<TransactionType>(defaultType);
  const [date, setDate] = useState(initialTx?.date || todayISO());
  const [category, setCategory] = useState(() => {
    if (initialTx?.category) return initialTx.category;
    if (defaultType === "RENT") return "Rent";
    return "";
  });
  const [amount, setAmount] = useState(
    initialTx ? String(initialTx.amount) : ""
  );
  const [baseRent, setBaseRent] = useState(
    initialTx?.base_rent_amount ? String(initialTx.base_rent_amount) : ""
  );
  const [rentPlatform, setRentPlatform] = useState(
    initialTx?.rent_platform ?? ""
  );
  const [platformFee, setPlatformFee] = useState(
    initialTx?.platform_fee ? String(initialTx.platform_fee) : ""
  );
  const [bankFeeGst, setBankFeeGst] = useState(
    initialTx?.bank_fee_gst ? String(initialTx.bank_fee_gst) : ""
  );
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(defaultMode);
  const [accountId, setAccountId] = useState(
    initialTx?.account_id ??
      getInitialAccountId(defaultType, defaultMode, creditCards, debitAccounts)
  );
  const [toAccountId, setToAccountId] = useState(
    initialTx?.to_account_id ??
      (defaultType === "TRANSFER"
        ? secondaryDebitId || primaryCardId || ""
        : "")
  );
  const [tags, setTags] = useState(initialTx?.tags || "");
  const [notes, setNotes] = useState(initialTx?.notes || "");

  if (!open) return null;
  if (saved) {
    return (
      <TransactionSuccess
        summary={saved}
        creditCards={creditCards}
        onAddAnother={() => {
          setSaved(null);
          setCategory(type === "RENT" ? "Rent" : "");
          setAddingCategory(false);
          setCategoryError(null);
          setAmount("");
          setBaseRent("");
          setPlatformFee("");
          setBankFeeGst("");
          setTags("");
          setNotes("");
          setError(null);
        }}
        onClose={() => {
          setSaved(null);
          onClose();
        }}
      />
    );
  }

  const rentCalc = calculateRentBreakdown(
    Number(baseRent) || 0,
    Number(platformFee) || 0,
    Number(bankFeeGst) || 0
  );

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setAddingCategory(false);
    setCategoryError(null);
    const nextGroup: CategoryMasterType =
      nextType === "INCOME"
        ? "INCOME"
        : nextType === "TRANSFER"
          ? "TRANSFER"
          : "EXPENSE";
    setNewCategoryIcon(getDefaultCategoryIconKey("", nextGroup));
    if (nextType === "INCOME") {
      setCategory("");
      setPaymentMode("BANK_TRANSFER");
      setAccountId(primaryDebitId);
    } else if (nextType === "RENT") {
      setCategory("Rent");
      setRentPlatform("");
      setPaymentMode("CREDIT_CARD");
      setAccountId(primaryCardId);
      setToAccountId("");
    } else if (nextType === "TRANSFER") {
      setCategory("");
      setPaymentMode("BANK_TRANSFER");
      setAccountId(primaryDebitId);
      setToAccountId(secondaryDebitId || primaryCardId || "");
    } else {
      setCategory("");
      const nextMode: PaymentMode =
        creditCards.length > 0
          ? "CREDIT_CARD"
          : debitAccounts.length > 0
            ? "UPI"
            : "CASH";
      setPaymentMode(nextMode);
      setAccountId(
        getInitialAccountId("EXPENSE", nextMode, creditCards, debitAccounts)
      );
    }
  };

  const activeCategoryGroup: CategoryMasterType =
    type === "INCOME" ? "INCOME" : type === "TRANSFER" ? "TRANSFER" : "EXPENSE";
  const categoriesForType = getMasterList(activeCategoryGroup);

  const handleCreateCategory = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed || isSavingCategory) return;
    if (isOfflineNow()) {
      setCategoryError("You are offline — reconnect to save a category.");
      return;
    }
    setCategoryError(null);
    startCategoryTransition(async () => {
      try {
        const res = await addCategoryAction({
          type: activeCategoryGroup,
          name: trimmed,
          icon: newCategoryIcon,
        });
        setLocalAddedCategories((prev) => [...prev, res.category]);
        setCategory(res.category.name);
        setNewCategoryName("");
        setNewCategoryIcon(getDefaultCategoryIconKey("", activeCategoryGroup));
        setAddingCategory(false);
      } catch (err) {
        setCategoryError(getActionErrorMessage(err, "Could not add category."));
      }
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending) return;
    setError(null);

    if (initialTx && isOfflineNow()) {
      setError(
        "Editing saved transactions requires an internet connection. New entries can be saved offline."
      );
      return;
    }

    if (!date) {
      setError("Please select a date.");
      return;
    }

    if (type !== "RENT" && !category.trim()) {
      setError("Please select a category.");
      return;
    }

    let resolvedAmount = rentCalc.totalCost;
    if (type !== "RENT") {
      const evaluated = evaluateAmountExpression(amount);
      if (evaluated === null || evaluated < 0) {
        setError("Please enter a valid amount or complete calculation.");
        return;
      }
      resolvedAmount = evaluated;
    }

    const payload = {
      date,
      type,
      category: type === "RENT" ? "Rent" : category,
      amount: resolvedAmount,
      base_rent_amount: type === "RENT" ? Number(baseRent) || 0 : 0,
      platform_fee: type === "RENT" ? Number(platformFee) || 0 : 0,
      bank_fee_gst: type === "RENT" ? Number(bankFeeGst) || 0 : 0,
      rent_platform: type === "RENT" ? rentPlatform : "",
      payment_mode: paymentMode,
      account_id: accountId,
      account_name: "",
      to_account_id: type === "TRANSFER" || type === "RENT" ? toAccountId : "",
      to_account_name:
        type === "TRANSFER" && toAccountId === WIFE_CASH_DESTINATION
          ? "Wife's Cash"
          : "",
      tags,
      notes,
    };

    const srcCard =
      paymentMode === "CREDIT_CARD"
        ? creditCards.find((c) => c.id === accountId)
        : undefined;
    const srcDebit = debitAccounts.find((a) => a.id === accountId);
    const destDebit = debitAccounts.find((a) => a.id === toAccountId);
    const destCard = creditCards.find((c) => c.id === toAccountId);

    const accountLabel = srcCard
      ? `${srcCard.card_name}${srcCard.last4 ? ` ··${srcCard.last4}` : ""}`
      : srcDebit
        ? `${srcDebit.account_name}${srcDebit.last4 ? ` ··${srcDebit.last4}` : ""}`
        : paymentMode === "CASH"
          ? "Cash In Hand"
          : undefined;
    const toAccountLabel =
      type === "TRANSFER" || type === "RENT"
        ? toAccountId === WIFE_CASH_DESTINATION
          ? "Wife's Cash"
          : destDebit
            ? `${destDebit.account_name}${destDebit.last4 ? ` ··${destDebit.last4}` : ""}`
            : destCard
              ? `${destCard.card_name}${destCard.last4 ? ` ··${destCard.last4}` : ""}`
              : type === "RENT"
                ? "External / Landlord"
                : undefined
        : undefined;

    startTransition(async () => {
      try {
        if (initialTx) {
          await updateTransactionAction(initialTx.id, payload);
          onClose();
        } else {
          const outcome = await saveOrQueueTransaction(payload);
          const summary: SavedSummary = {
            transactionId: outcome.transactionId,
            type: payload.type,
            amount: payload.amount,
            category: payload.category,
            date: payload.date,
            paymentMode: payload.payment_mode,
            accountId: payload.account_id,
            accountLabel,
            accountLogoKey: srcCard?.logo_key || srcDebit?.logo_key,
            accountHint: srcCard
              ? `${srcCard.issuer} ${srcCard.card_name}`
              : srcDebit
                ? `${srcDebit.bank_name} ${srcDebit.account_name}`
                : undefined,
            accountKind: srcCard ? "card" : "bank",
            accountAvailableBalance:
              outcome.mode === "QUEUED"
                ? undefined
                : srcCard
                  ? Math.max(
                      0,
                      srcCard.available_balance +
                        (payload.type === "INCOME"
                          ? payload.amount
                          : -payload.amount)
                    )
                  : srcDebit
                    ? payload.type === "INCOME"
                      ? srcDebit.current_balance + payload.amount
                      : srcDebit.current_balance - payload.amount
                    : undefined,
            toAccountLabel,
            rentPlatform: payload.rent_platform,
            tags: payload.tags,
            notes: payload.notes,
            savedAt: new Date().toISOString(),
            queued: outcome.mode === "QUEUED",
          };
          setSaved(summary);
        }
      } catch (err) {
        setError(getActionErrorMessage(err, "Failed to save transaction."));
      }
    });
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      disabled={isPending}
      size="md"
      eyebrow={initialTx ? "Edit Entry" : "Quick Add"}
      title={initialTx ? "Edit Transaction" : "Quick Add Transaction"}
      subtitle="Saved to Neon Postgres & updates linked balances"
    >
      <div
        role="tablist"
        aria-label="Transaction type"
        className="glass mb-5 grid grid-cols-4 gap-1 rounded-[20px] p-1 sm:rounded-full"
      >
        {(
          [
            {
              id: "EXPENSE",
              label: "Expense",
              icon: ArrowUpFromLine,
              activeClass: "btn-red border-transparent",
              idleIconClass: "text-brand-400/80",
            },
            {
              id: "INCOME",
              label: "Income",
              icon: ArrowDownToLine,
              activeClass:
                "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 shadow-sm dark:bg-emerald-500/20 dark:text-emerald-300",
              idleIconClass: "text-emerald-500/80",
            },
            {
              id: "RENT",
              label: "CC Rent",
              icon: House,
              activeClass:
                "border-orange-500/35 bg-orange-500/15 text-orange-700 shadow-sm dark:bg-orange-500/20 dark:text-orange-300",
              idleIconClass: "text-orange-400/80",
            },
            {
              id: "TRANSFER",
              label: "Transfer",
              icon: ArrowRightLeft,
              activeClass:
                "border-foreground/20 bg-foreground/10 text-foreground shadow-sm",
              idleIconClass: "text-muted-foreground",
            },
          ] as const
        ).map(({ id: t, label, icon: TabIcon, activeClass, idleIconClass }) => {
          const selected = type === t;
          return (
            <button
              key={t}
              type="button"
              role="tab"
              disabled={isPending}
              aria-selected={selected}
              onClick={() => {
                if (t !== type && !isPending) {
                  triggerSwitch(() => handleTypeChange(t));
                }
              }}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-1 whitespace-nowrap rounded-2xl border px-1 py-1.5 text-[10.5px] font-semibold leading-none transition-all sm:min-h-0 sm:flex-row sm:gap-1.5 sm:rounded-full sm:px-2 sm:py-2 sm:text-xs ${
                selected
                  ? activeClass
                  : "border-transparent text-muted-foreground hover:bg-accent/50 hover:text-foreground"
              }`}
            >
              <TabIcon
                aria-hidden="true"
                className={`h-3.5 w-3.5 shrink-0 ${
                  selected ? "" : idleIconClass
                }`}
              />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {isSwitching ? (
        <div aria-busy="true" className="space-y-4 py-1">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
          <Skeleton className="h-10 w-full rounded-xl" />
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Date
              </label>
              <DatePicker value={date} onChange={setDate} required />
            </div>
            {type !== "RENT" ? (
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-muted-foreground">
                    Category
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingCategory((v) => !v);
                      setCategoryError(null);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-400 hover:text-brand-300"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{addingCategory ? "Close" : "Add extra"}</span>
                  </button>
                </div>
                {addingCategory ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <CategoryIconPicker
                        value={newCategoryIcon}
                        onChange={setNewCategoryIcon}
                        compact
                      />
                      <Input
                        placeholder="New category name"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        maxLength={60}
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleCreateCategory();
                          } else if (e.key === "Escape") {
                            setAddingCategory(false);
                            setCategoryError(null);
                          }
                        }}
                      />
                      <Button
                        type="button"
                        size="icon"
                        loading={isSavingCategory}
                        disabled={isSavingCategory || !newCategoryName.trim()}
                        onClick={handleCreateCategory}
                        title="Save category"
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                    </div>
                    {categoryError && (
                      <p className="text-[11px] text-destructive">
                        {categoryError}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-input bg-background/60 text-brand-400"
                      title={category || "Category icon"}
                    >
                      <CategoryIcon
                        categoryName={category}
                        group={activeCategoryGroup}
                        className="h-4 w-4"
                      />
                    </span>
                    <Select
                      value={category}
                      onChange={(e) => {
                        setCategory(e.target.value);
                        if (error === "Please select a category.") {
                          setError(null);
                        }
                      }}
                      required
                    >
                      <option value="">Select category</option>
                      {category && !categoriesForType.includes(category) && (
                        <option value={category}>{category}</option>
                      )}
                      {categoriesForType.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Base Rent Amount
                </label>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={baseRent}
                  onChange={(e) => setBaseRent(e.target.value)}
                  required
                />
              </div>
            )}
          </div>

          {type === "RENT" ? (
            <div className="rounded-xl border border-brand-500/20 bg-brand-500/5 p-3.5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-brand-500">
                <Calculator className="h-3.5 w-3.5" />
                Rent Fee Breakdown (Tracked Separately for Analytics)
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Rent Platform
                </label>
                <Select
                  value={rentPlatform}
                  onChange={(e) => setRentPlatform(e.target.value)}
                >
                  <option value="">Select platform</option>
                  {RENT_PLATFORM_PRESETS.map((p) => (
                    <option key={p.id} value={p.id} data-platform-logo={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                    Platform Fee
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={platformFee}
                    onChange={(e) => setPlatformFee(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                    Bank Processing Fee + GST
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={bankFeeGst}
                    onChange={(e) => setBankFeeGst(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-500/15 pt-2 text-xs">
                <span className="text-muted-foreground">
                  Total Fees: {formatCurrency(rentCalc.totalFees)} (
                  {rentCalc.surchargePct.toFixed(2)}%)
                </span>
                <span className="font-semibold tabular-nums text-foreground">
                  True Total: {formatCurrency(rentCalc.totalCost)}
                </span>
              </div>
            </div>
          ) : (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Amount
              </label>
              <AmountInputWithCalculator
                value={amount}
                onChange={setAmount}
                required
              />
            </div>
          )}

          {type === "TRANSFER" ? (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  From Account
                </label>
                <Select
                  value={paymentMode === "CASH" ? "__CASH__" : accountId}
                  onChange={(e) => {
                    if (e.target.value === "__CASH__") {
                      setPaymentMode("CASH");
                      setAccountId("");
                    } else {
                      setPaymentMode("BANK_TRANSFER");
                      setAccountId(e.target.value);
                    }
                  }}
                  required
                >
                  <option value="">Select source</option>
                  <option value="__CASH__">Cash In Hand</option>
                  {debitAccounts.map((a) => (
                    <option
                      key={a.id}
                      value={a.id}
                      data-bank-logo={a.logo_key || ""}
                      data-bank-hint={`${a.bank_name} ${a.account_name}`}
                      data-bank-kind="bank"
                    >
                      {a.account_name} (••{a.last4})
                      {a.is_primary ? " · Primary" : ""}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  To Account / Card
                </label>
                <Select
                  value={toAccountId}
                  onChange={(e) => {
                    setToAccountId(e.target.value);
                    if (e.target.value === WIFE_CASH_DESTINATION) {
                      setCategory("Wife&apos;s Cash");
                    }
                  }}
                  required
                >
                  <option value="">Select destination</option>
                  {debitAccounts.map((a) => (
                    <option
                      key={a.id}
                      value={a.id}
                      data-bank-logo={a.logo_key || ""}
                      data-bank-hint={`${a.bank_name} ${a.account_name}`}
                      data-bank-kind="bank"
                    >
                      {a.account_name} (••{a.last4})
                      {a.is_primary ? " · Primary" : ""}
                    </option>
                  ))}
                  {creditCards.map((c) => (
                    <option
                      key={c.id}
                      value={c.id}
                      data-bank-logo={c.logo_key || ""}
                      data-bank-hint={`${c.issuer} ${c.card_name}`}
                      data-bank-kind="card"
                    >
                      Card: {c.card_name}
                      {c.last4 ? ` (••${c.last4})` : ""}
                      {c.is_primary ? " · Primary" : ""}
                    </option>
                  ))}
                  <option value={WIFE_CASH_DESTINATION}>
                    Wife&apos;s Cash
                  </option>
                </Select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Payment Mode
                </label>
                <Select
                  value={paymentMode}
                  onChange={(e) => {
                    const mode = e.target.value as PaymentMode;
                    setPaymentMode(mode);
                    setAccountId(
                      getInitialAccountId(
                        type,
                        mode,
                        creditCards,
                        debitAccounts
                      )
                    );
                  }}
                >
                  <option value="CREDIT_CARD" data-payment-mode="CREDIT_CARD">
                    Credit Card
                  </option>
                  <option value="DEBIT_CARD" data-payment-mode="DEBIT_CARD">
                    Debit Card
                  </option>
                  <option value="UPI" data-payment-mode="UPI">
                    UPI
                  </option>
                  <option
                    value="BANK_TRANSFER"
                    data-payment-mode="BANK_TRANSFER"
                  >
                    Bank Transfer
                  </option>
                  <option value="CASH" data-payment-mode="CASH">
                    Cash
                  </option>
                </Select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  {paymentMode === "CREDIT_CARD" ? (
                    <span className="inline-flex items-center gap-1">
                      <CardIcon className="h-3 w-3" /> Credit Card
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="h-3 w-3" /> Bank / Wallet
                    </span>
                  )}
                </label>
                <Select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  <option value="">None / Cash</option>
                  {paymentMode === "CREDIT_CARD"
                    ? creditCards.map((c) => (
                        <option
                          key={c.id}
                          value={c.id}
                          data-bank-logo={c.logo_key || ""}
                          data-bank-hint={`${c.issuer} ${c.card_name}`}
                          data-bank-kind="card"
                        >
                          {c.card_name}
                          {c.last4 ? ` (••${c.last4})` : ""}
                          {c.is_primary ? " · Primary" : ""}
                        </option>
                      ))
                    : debitAccounts.map((a) => (
                        <option
                          key={a.id}
                          value={a.id}
                          data-bank-logo={a.logo_key || ""}
                          data-bank-hint={`${a.bank_name} ${a.account_name}`}
                          data-bank-kind="bank"
                        >
                          {a.account_name} (••{a.last4})
                          {a.is_primary ? " · Primary" : ""}
                        </option>
                      ))}
                </Select>
              </div>
            </div>
          )}

          {type === "RENT" && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Transfer Base Rent To Account (Optional)
              </label>
              <Select
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
              >
                <option value="">
                  External / Landlord (don&apos;t credit my accounts)
                </option>
                {debitAccounts
                  .filter((a) => a.id !== accountId)
                  .map((a) => (
                    <option
                      key={a.id}
                      value={a.id}
                      data-bank-logo={a.logo_key || ""}
                      data-bank-hint={`${a.bank_name} ${a.account_name}`}
                      data-bank-kind="bank"
                    >
                      Credit {a.account_name}
                      {a.last4 ? ` (••${a.last4})` : ""}
                      {a.is_primary ? " · Primary" : ""}
                    </option>
                  ))}
              </Select>
              {toAccountId && (
                <p className="mt-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(rentCalc.totalCost)} charged on card ·{" "}
                  {formatCurrency(
                    Number(baseRent) > 0 ? Number(baseRent) : rentCalc.totalCost
                  )}{" "}
                  base rent added to selected account.
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Tags
              </label>
              <TagMultiSelect value={tags} onChange={setTags} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Notes
              </label>
              <Input
                placeholder="Optional memo"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          {!initialTx && !online && !isPending && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300"
            >
              <span>
                Offline mode — saving now stores locally and auto-syncs to Neon
                Postgres once online.
              </span>
            </div>
          )}

          <SaveStatusNotice
            isPending={isPending}
            showOfflineHint={Boolean(initialTx)}
            label={
              initialTx
                ? "Updating transaction..."
                : "Saving transaction to ledger..."
            }
            slowLabel="Connection is slow — queuing safely in offline outbox..."
            error={error}
          />

          <div className="mt-2 flex flex-wrap items-center justify-end gap-2.5 border-t border-border/70 pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" loading={isPending}>
              {isPending
                ? "Saving..."
                : initialTx
                  ? "Update Transaction"
                  : "Save Transaction"}
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
