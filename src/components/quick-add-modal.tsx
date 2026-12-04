"use client";

import { useState, useTransition } from "react";
import {
  Building2,
  Calculator,
  CreditCard as CardIcon,
  Plus,
  X,
} from "lucide-react";
import {
  addTransactionAction,
  updateTransactionAction,
} from "@/app/actions/finance";
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  TRANSFER_CATEGORIES,
} from "@/lib/constants";
import { calculateRentBreakdown } from "@/lib/finance-logic";
import { formatCurrency, todayISO } from "@/lib/utils";
import type {
  CreditCard,
  DebitAccount,
  PaymentMode,
  Transaction,
  TransactionType,
} from "@/types/finance";
import { DatePicker } from "./ui/date-picker";
import { Button, Input, Select } from "./ui/primitives";
import { TagMultiSelect } from "./ui/tag-multi-select";

function getInitialAccountId(
  type: TransactionType,
  paymentMode: PaymentMode,
  creditCards: CreditCard[],
  debitAccounts: DebitAccount[]
) {
  if (type === "TRANSFER") return debitAccounts[0]?.id || "";
  if (paymentMode === "CREDIT_CARD") return creditCards[0]?.id || "";
  return debitAccounts[0]?.id || "";
}

export function TransactionFormModal({
  open,
  onClose,
  creditCards,
  debitAccounts,
  initialTx,
}: {
  open: boolean;
  onClose: () => void;
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
  initialTx?: Transaction | null;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const defaultType: TransactionType = initialTx?.type ?? "EXPENSE";
  const defaultMode: PaymentMode = initialTx?.payment_mode ?? "CREDIT_CARD";

  const [type, setType] = useState<TransactionType>(defaultType);
  const [date, setDate] = useState(initialTx?.date || todayISO());
  const [category, setCategory] = useState(
    initialTx?.category || "Food & Dining"
  );
  const [amount, setAmount] = useState(
    initialTx ? String(initialTx.amount) : ""
  );
  const [baseRent, setBaseRent] = useState(
    initialTx?.base_rent_amount ? String(initialTx.base_rent_amount) : ""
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
      (debitAccounts[1]?.id || creditCards[0]?.id || "")
  );
  const [tags, setTags] = useState(initialTx?.tags || "");
  const [notes, setNotes] = useState(initialTx?.notes || "");

  if (!open) return null;

  const rentCalc = calculateRentBreakdown(
    Number(baseRent) || 0,
    Number(platformFee) || 0,
    Number(bankFeeGst) || 0
  );

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    if (nextType === "INCOME") {
      setCategory(INCOME_CATEGORIES[0]);
      setPaymentMode("BANK_TRANSFER");
      setAccountId(debitAccounts[0]?.id || "");
    } else if (nextType === "RENT") {
      setCategory("Rent");
      setPaymentMode("CREDIT_CARD");
      setAccountId(creditCards[0]?.id || "");
    } else if (nextType === "TRANSFER") {
      setCategory(TRANSFER_CATEGORIES[0]);
      setPaymentMode("BANK_TRANSFER");
      setAccountId(debitAccounts[0]?.id || "");
      setToAccountId(debitAccounts[1]?.id || creditCards[0]?.id || "");
    } else {
      setCategory(EXPENSE_CATEGORIES[0]);
      if (paymentMode === "CREDIT_CARD") {
        setAccountId(creditCards[0]?.id || "");
      }
    }
  };

  const categoriesForType =
    type === "INCOME"
      ? INCOME_CATEGORIES
      : type === "TRANSFER"
        ? TRANSFER_CATEGORIES
        : EXPENSE_CATEGORIES;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!date) {
      setError("Please select a date.");
      return;
    }

    const payload = {
      date,
      type,
      category: type === "RENT" ? "Rent" : category,
      amount: type === "RENT" ? rentCalc.totalCost : Number(amount) || 0,
      base_rent_amount: type === "RENT" ? Number(baseRent) || 0 : 0,
      platform_fee: type === "RENT" ? Number(platformFee) || 0 : 0,
      bank_fee_gst: type === "RENT" ? Number(bankFeeGst) || 0 : 0,
      payment_mode: paymentMode,
      account_id: accountId,
      account_name: "",
      to_account_id: type === "TRANSFER" ? toAccountId : "",
      to_account_name: "",
      tags,
      notes,
    };

    startTransition(async () => {
      try {
        if (initialTx) {
          await updateTransactionAction(initialTx.id, payload);
        } else {
          await addTransactionAction(payload);
        }
        onClose();
        if (!initialTx) {
          setAmount("");
          setBaseRent("");
          setPlatformFee("");
          setBankFeeGst("");
          setNotes("");
          setTags("");
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to save transaction"
        );
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="app-scroll max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-2xl border border-border bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:p-6 sm:pb-6">
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-border/70 pb-3.5">
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              {initialTx ? "Edit Transaction" : "Quick Add Transaction"}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Synced directly to Google Sheets & updates linked balances
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Transaction type"
          className="mb-5 grid grid-cols-4 gap-1 rounded-xl border border-border/80 bg-muted/60 p-1"
        >
          {(["EXPENSE", "INCOME", "RENT", "TRANSFER"] as const).map((t) => {
            const activeColors: Record<TransactionType, string> = {
              EXPENSE:
                "border-rose-500/35 bg-rose-500/15 text-rose-600 shadow-sm dark:bg-rose-500/20 dark:text-rose-300",
              INCOME:
                "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 shadow-sm dark:bg-emerald-500/20 dark:text-emerald-300",
              RENT: "border-indigo-500/35 bg-indigo-500/15 text-indigo-700 shadow-sm dark:bg-indigo-500/20 dark:text-indigo-300",
              TRANSFER:
                "border-amber-500/35 bg-amber-500/15 text-amber-700 shadow-sm dark:bg-amber-500/20 dark:text-amber-300",
            };
            const selected = type === t;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => handleTypeChange(t)}
                className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-all ${
                  selected
                    ? activeColors[t]
                    : "border-transparent text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                }`}
              >
                {t === "RENT"
                  ? "CC Rent"
                  : t === "INCOME"
                    ? "Income"
                    : t === "TRANSFER"
                      ? "Transfer"
                      : "Expense"}
              </button>
            );
          })}
        </div>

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
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Category
                </label>
                <Select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {!categoriesForType.includes(category as never) && (
                    <option value={category}>{category}</option>
                  )}
                  {categoriesForType.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Base Rent Amount
                </label>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="25000"
                  value={baseRent}
                  onChange={(e) => setBaseRent(e.target.value)}
                  required
                />
              </div>
            )}
          </div>

          {type === "RENT" ? (
            <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-3.5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-500">
                <Calculator className="h-3.5 w-3.5" />
                Rent Fee Breakdown (Tracked Separately for Analytics)
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                    Platform Fee (CRED/NoBroker)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="350"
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
                    placeholder="295"
                    value={bankFeeGst}
                    onChange={(e) => setBankFeeGst(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-indigo-500/15 pt-2 text-xs">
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
              <div className="flex h-11 w-full items-center rounded-xl border border-input bg-background/80 px-3 shadow-sm transition-colors focus-within:outline-none focus-within:ring-2 focus-within:ring-ring">
                <span className="select-none pr-2 text-sm font-medium text-muted-foreground">
                  ₹
                </span>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  className="h-full w-full bg-transparent text-base font-semibold tabular-nums text-foreground placeholder:text-muted-foreground focus:outline-none"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          {type === "TRANSFER" ? (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  From Account
                </label>
                <Select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  required
                >
                  <option value="">Select source</option>
                  {debitAccounts.map((a) => (
                    <option
                      key={a.id}
                      value={a.id}
                      data-bank-logo={a.logo_key || ""}
                      data-bank-hint={`${a.bank_name} ${a.account_name}`}
                      data-bank-kind="bank"
                    >
                      {a.account_name} (••{a.last4})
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
                  onChange={(e) => setToAccountId(e.target.value)}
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
                      Card: {c.card_name} (••{c.last4})
                    </option>
                  ))}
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
                    if (mode === "CREDIT_CARD") {
                      setAccountId(creditCards[0]?.id || "");
                    } else {
                      setAccountId(debitAccounts[0]?.id || "");
                    }
                  }}
                >
                  <option value="CREDIT_CARD">Credit Card</option>
                  <option value="DEBIT_CARD">Debit Card</option>
                  <option value="UPI">UPI</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CASH">Cash</option>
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
                          {c.card_name} (••{c.last4})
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
                        </option>
                      ))}
                </Select>
              </div>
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

          {error && (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="mt-2 flex items-center justify-end gap-2.5 border-t border-border/70 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Saving to Sheets..."
                : initialTx
                  ? "Update Transaction"
                  : "Save Transaction"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function QuickAddTransactionModal({
  creditCards,
  debitAccounts,
}: {
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 transition hover:bg-indigo-500 active:scale-95"
      >
        <Plus className="h-4 w-4" />
        <span>Add Transaction</span>
      </button>

      {open && (
        <TransactionFormModal
          open={open}
          onClose={() => setOpen(false)}
          creditCards={creditCards}
          debitAccounts={debitAccounts}
        />
      )}
    </>
  );
}
