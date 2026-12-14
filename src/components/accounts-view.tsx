"use client";

import { useMemo, useState, useTransition } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Building2,
  ChevronRight,
  Pencil,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import {
  addDebitAccountAction,
  deleteRecordAction,
  setPrimaryDebitAccountAction,
  updateDebitAccountAction,
} from "@/app/actions/finance";
import { CASH_ASSET_ID, getTransactionsForAsset } from "@/lib/finance-logic";
import { cn } from "@/lib/utils";
import type { DebitAccount, Transaction } from "@/types/finance";
import {
  AssetTransactionsModal,
  type SelectedAssetMeta,
} from "./asset-transactions-modal";
import { BankLogo, BankLogoPicker } from "./ui/bank-logo";
import { CurrencyAmount } from "./ui/currency";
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
import { PageHero, useCommonActions } from "./ui/page-hero";
import { ConfirmDialog } from "./ui/confirm-dialog";
import {
  getActionErrorMessage,
  isOfflineNow,
  SaveStatusNotice,
} from "./ui/save-status";

const ACCOUNT_TYPE_LABELS: Record<DebitAccount["account_type"], string> = {
  SAVINGS: "Savings",
  CHECKING: "Checking",
  WALLET: "UPI Wallet",
};

const ACCOUNT_TYPE_THEMES: Record<
  DebitAccount["account_type"],
  { bar: string; glow: string }
> = {
  SAVINGS: {
    bar: "from-cyan-500 to-emerald-400",
    glow: "bg-cyan-500/15",
  },
  CHECKING: {
    bar: "from-indigo-500 to-sky-400",
    glow: "bg-indigo-500/15",
  },
  WALLET: {
    bar: "from-violet-500 to-amber-400",
    glow: "bg-violet-500/15",
  },
};

export function AccountsView({
  accounts,
  transactions = [],
}: {
  accounts: DebitAccount[];
  transactions?: Transaction[];
}) {
  const [selectedAsset, setSelectedAsset] = useState<SelectedAssetMeta | null>(
    null
  );
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DebitAccount | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [accountName, setAccountName] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountType, setAccountType] =
    useState<DebitAccount["account_type"]>("SAVINGS");
  const [last4, setLast4] = useState("");
  const [balance, setBalance] = useState("");
  const [logoKey, setLogoKey] = useState("");
  const [isPrimary, setIsPrimary] = useState(false);

  const common = useCommonActions();

  const txCountByAccountId = useMemo(
    () =>
      new Map(
        accounts.map((a) => [
          a.id,
          getTransactionsForAsset(transactions, a.id).length,
        ])
      ),
    [accounts, transactions]
  );
  const cashFlow = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    let count = 0;
    for (const tx of transactions) {
      if (tx.payment_mode !== "CASH") continue;
      if (tx.type === "INCOME") {
        inflow += tx.amount;
        count += 1;
      } else if (tx.type === "EXPENSE" || tx.type === "RENT") {
        outflow += tx.amount;
        count += 1;
      } else if (tx.type === "TRANSFER") {
        outflow += tx.amount;
        count += 1;
      }
    }
    return { inflow, outflow, count, balance: inflow - outflow };
  }, [transactions]);

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setAccountName("");
    setBankName("");
    setAccountType("SAVINGS");
    setLast4("");
    setBalance("");
    setLogoKey("");
    setIsPrimary(!accounts.some((a) => Boolean(a.is_primary)));
    setFormError(null);
  };

  const startEdit = (acc: DebitAccount) => {
    setEditingId(acc.id);
    setAccountName(acc.account_name);
    setBankName(acc.bank_name);
    setAccountType(acc.account_type);
    setLast4(acc.last4);
    setBalance(String(acc.current_balance));
    setLogoKey(acc.logo_key || "");
    setIsPrimary(Boolean(acc.is_primary));
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending) return;
    if (isOfflineNow()) {
      setFormError(
        "You appear to be offline. Reconnect to the internet and try again."
      );
      return;
    }
    setFormError(null);
    const payload = {
      account_name: accountName,
      bank_name: bankName,
      account_type: accountType,
      last4,
      current_balance: Number(balance) || 0,
      logo_key: logoKey,
      is_primary: isPrimary,
    };

    startTransition(async () => {
      try {
        if (editingId) {
          await updateDebitAccountAction(editingId, payload);
        } else {
          await addDebitAccountAction(payload);
        }
        resetForm();
      } catch (err) {
        setFormError(
          getActionErrorMessage(err, "Failed to save bank account.")
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHero
        label="Total Balance"
        value={
          accounts.reduce((s, a) => s + a.current_balance, 0) + cashFlow.balance
        }
        stats={[
          {
            label: "Inflow",
            value:
              accounts.reduce((s, a) => s + a.total_inflow, 0) +
              cashFlow.inflow,
            tone: "positive",
          },
          {
            label: "Outflow",
            value:
              accounts.reduce((s, a) => s + a.total_outflow, 0) +
              cashFlow.outflow,
            tone: "negative",
          },
        ]}
        actions={[
          {
            label: "Add account",
            icon: Plus,
            primary: true,
            onClick: () => {
              const opening = !(showForm && !editingId);
              resetForm();
              if (opening) setShowForm(true);
            },
          },
          common.income,
          common.transfer,
          common.more,
        ]}
      />

      <ModalDialog
        open={showForm}
        onClose={resetForm}
        disabled={isPending}
        size="lg"
        eyebrow={editingId ? "Update Account" : "Add Bank / Wallet"}
        title={
          editingId ? "Edit Bank / Debit Account" : "New Bank / Debit Account"
        }
      >
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div>
            <FieldLabel>Bank Logo</FieldLabel>
            <BankLogoPicker
              value={logoKey}
              kind="bank"
              bankHint={`${bankName} ${accountName}`}
              onChange={(nextKey, bankLabel) => {
                setLogoKey(nextKey);
                if (bankLabel && !bankName.trim()) {
                  setBankName(bankLabel);
                }
              }}
            />
          </div>
          <div>
            <FieldLabel>Account Name</FieldLabel>
            <Input
              placeholder="e.g. Federal Salary"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel>Bank / Provider</FieldLabel>
            <Input
              placeholder="e.g. Federal Bank"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel>Account Type</FieldLabel>
            <Select
              value={accountType}
              onChange={(e) =>
                setAccountType(e.target.value as DebitAccount["account_type"])
              }
            >
              <option value="SAVINGS">Savings</option>
              <option value="CHECKING">Checking</option>
              <option value="WALLET">UPI / Wallet</option>
            </Select>
          </div>
          <div>
            <FieldLabel>Last 4 Digits</FieldLabel>
            <Input
              placeholder="1234"
              maxLength={4}
              value={last4}
              onChange={(e) => setLast4(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel>
              {editingId ? "Current Balance" : "Opening Balance"}
            </FieldLabel>
            <Input
              type="number"
              step="0.01"
              placeholder="0.00"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              required
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/40 px-3.5 py-2.5 transition-colors hover:border-brand-500/40">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    isPrimary
                      ? "bg-brand-500/20 text-brand-400"
                      : "bg-secondary text-muted-foreground"
                  }`}
                >
                  <Star
                    className={`h-4 w-4 ${isPrimary ? "fill-current" : ""}`}
                  />
                </span>
                <div className="min-w-0">
                  <span className="block text-sm font-medium">
                    Set as primary bank account
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Auto-selected by default when logging income, UPI / debit
                    expenses, and transfers
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={isPrimary}
                onChange={(e) => setIsPrimary(e.target.checked)}
                className="h-4 w-4 shrink-0 accent-brand-500"
              />
            </label>
          </div>
          <SaveStatusNotice
            className="sm:col-span-2 lg:col-span-3"
            isPending={isPending}
            label={
              editingId ? "Updating bank account..." : "Saving bank account..."
            }
            error={formError}
          />
          <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={resetForm}
            >
              Cancel
            </Button>
            <Button type="submit" loading={isPending}>
              {isPending
                ? "Saving..."
                : editingId
                  ? "Update Account"
                  : "Save Account"}
            </Button>
          </div>
        </form>
      </ModalDialog>

      <Card className="glass group relative overflow-hidden rounded-[24px] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-500/35 hover:shadow-[0_16px_38px_-14px_rgba(16,185,129,0.28)] active:scale-[0.995] sm:p-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-500 to-teal-400 opacity-80"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-32 w-40 rounded-full bg-emerald-500/18 blur-2xl transition-opacity duration-300 group-hover:opacity-100"
        />
        <button
          type="button"
          onClick={() =>
            setSelectedAsset({
              id: CASH_ASSET_ID,
              kind: "cash",
              title: "Cash In Hand",
              subtitle: "Physical wallet · Recorded cash only",
              bankHint: "Cash In Hand",
            })
          }
          aria-label="View cash transactions"
          className="relative block w-full cursor-pointer space-y-3.5 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/12 text-emerald-500 shadow-sm transition-transform duration-200 group-hover:scale-[1.04]">
                <Banknote className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="text-[15px] font-bold tracking-tight text-foreground">
                    Cash In Hand
                  </h2>
                  <Badge className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-500 dark:text-emerald-400">
                    Physical wallet
                  </Badge>
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Recorded cash transactions only
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-emerald-500 transition-transform duration-200 group-hover:translate-x-0.5 dark:text-emerald-400">
              {cashFlow.count} txn{cashFlow.count === 1 ? "" : "s"}
              <ChevronRight className="h-3.5 w-3.5 opacity-80" />
            </span>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-foreground/[0.07] bg-gradient-to-br from-foreground/[0.04] via-background/45 to-background/65 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Cash Balance
              </span>
              <p
                className={cn(
                  "mt-0.5 text-2xl font-extrabold tracking-tight tabular-nums",
                  cashFlow.balance < 0 ? "text-rose-400" : "text-foreground"
                )}
              >
                <CurrencyAmount value={cashFlow.balance} />
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:w-auto sm:min-w-[260px]">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/15 bg-emerald-500/[0.06] px-3 py-2">
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <ArrowDownLeft className="h-3 w-3 text-emerald-500" />
                  In
                </span>
                <span className="text-xs font-semibold tabular-nums text-emerald-500 dark:text-emerald-400">
                  <CurrencyAmount value={cashFlow.inflow} prefix="+" />
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/15 bg-rose-500/[0.06] px-3 py-2">
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <ArrowUpRight className="h-3 w-3 text-rose-500" />
                  Out
                </span>
                <span className="text-xs font-semibold tabular-nums text-rose-500 dark:text-rose-400">
                  <CurrencyAmount value={cashFlow.outflow} prefix="−" />
                </span>
              </div>
            </div>
          </div>
        </button>
      </Card>

      {accounts.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6" />}
          title="No Bank or Wallet Accounts Added"
          description="Add your savings, checking, or UPI wallet accounts to monitor liquid balances."
          action={
            <Button size="sm" onClick={() => setShowForm(true)}>
              <Plus className="h-3.5 w-3.5" /> Add Account
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {accounts.map((acc) => {
            const isNegative = acc.current_balance < 0;
            const accTxCount = txCountByAccountId.get(acc.id) ?? 0;
            const theme = ACCOUNT_TYPE_THEMES[acc.account_type];
            return (
              <Card
                key={acc.id}
                className={cn(
                  "group relative flex flex-col justify-between overflow-hidden rounded-[24px] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/20 hover:shadow-[0_16px_38px_-14px_rgba(0,0,0,0.55)] active:scale-[0.992] sm:p-5",
                  acc.is_primary
                    ? "glass-wine border-brand-500/45 ring-1 ring-brand-500/20"
                    : "glass"
                )}
              >
                <div
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r opacity-75",
                    acc.is_primary ? "from-brand-500 to-rose-400" : theme.bar
                  )}
                />
                <div
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full blur-2xl transition-opacity duration-300",
                    acc.is_primary
                      ? "bg-brand-500/20 opacity-100"
                      : `${theme.glow} opacity-70 group-hover:opacity-100`
                  )}
                />

                <button
                  type="button"
                  onClick={() =>
                    setSelectedAsset({
                      id: acc.id,
                      kind: "bank",
                      title: acc.account_name,
                      subtitle: `${acc.bank_name}${acc.last4 ? ` · •••• ${acc.last4}` : ""} · ${ACCOUNT_TYPE_LABELS[acc.account_type]}`,
                      logoKey: acc.logo_key,
                      bankHint: `${acc.bank_name} ${acc.account_name}`,
                      last4: acc.last4,
                    })
                  }
                  aria-label={`View transactions for ${acc.account_name}`}
                  className="relative block w-full cursor-pointer space-y-3.5 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400/60"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <BankLogo
                        logoKey={acc.logo_key}
                        hint={`${acc.bank_name} ${acc.account_name}`}
                        kind="bank"
                        size="md"
                        className="rounded-xl shadow-md ring-1 ring-white/10 transition-transform duration-200 group-hover:scale-[1.04]"
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-[15px] font-bold tracking-tight text-foreground">
                          {acc.account_name}
                        </h3>
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground tabular-nums">
                          {acc.bank_name}
                          {acc.last4 ? ` · •••• ${acc.last4}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                      {acc.is_primary && (
                        <Badge
                          tone="info"
                          className="gap-1 px-2 py-0.5 text-[10px]"
                        >
                          <Star className="h-2.5 w-2.5 fill-current" />
                          Primary
                        </Badge>
                      )}
                      <Badge className="rounded-full border border-border/70 bg-background/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {ACCOUNT_TYPE_LABELS[acc.account_type]}
                      </Badge>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-foreground/[0.07] bg-gradient-to-br from-foreground/[0.04] via-background/45 to-background/65 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Available Balance
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-400 transition-transform duration-200 group-hover:translate-x-0.5">
                        {isNegative && (
                          <span className="mr-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-400">
                            Overdrawn
                          </span>
                        )}
                        {accTxCount} txn{accTxCount === 1 ? "" : "s"}
                        <ChevronRight className="h-3.5 w-3.5 opacity-80" />
                      </span>
                    </div>
                    <p
                      className={cn(
                        "mt-1 text-2xl font-extrabold tracking-tight tabular-nums",
                        isNegative ? "text-rose-400" : "text-foreground"
                      )}
                    >
                      <CurrencyAmount value={acc.current_balance} />
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/15 bg-emerald-500/[0.05] px-3 py-2">
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        <ArrowDownLeft className="h-3 w-3 text-emerald-500" />
                        In
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-emerald-500 dark:text-emerald-400">
                        <CurrencyAmount value={acc.total_inflow} prefix="+" />
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/15 bg-rose-500/[0.05] px-3 py-2">
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        <ArrowUpRight className="h-3 w-3 text-rose-500" />
                        Out
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-rose-500 dark:text-rose-400">
                        <CurrencyAmount value={acc.total_outflow} prefix="−" />
                      </span>
                    </div>
                  </div>
                </button>

                <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        await setPrimaryDebitAccountAction(
                          acc.id,
                          !acc.is_primary
                        );
                      })
                    }
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors disabled:opacity-50",
                      acc.is_primary
                        ? "border-brand-500/40 bg-brand-500/15 text-brand-400 hover:bg-brand-500/20"
                        : "border-border/70 bg-background/40 text-muted-foreground hover:border-foreground/20 hover:text-foreground"
                    )}
                  >
                    <Star
                      className={cn(
                        "h-3.5 w-3.5",
                        acc.is_primary && "fill-current"
                      )}
                    />
                    {acc.is_primary ? "Primary" : "Set Primary"}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => startEdit(acc)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border/70 bg-background/40 px-3 text-xs font-medium text-foreground/85 transition-colors hover:border-foreground/20 hover:bg-accent hover:text-foreground disabled:opacity-50"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      aria-label={`Delete ${acc.account_name}`}
                      onClick={() => setPendingDelete(acc)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/70 bg-background/40 text-muted-foreground transition-colors hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-400 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <AssetTransactionsModal
        key={selectedAsset?.id ?? "none"}
        asset={selectedAsset}
        transactions={transactions}
        onClose={() => setSelectedAsset(null)}
      />

      {pendingDelete && (
        <ConfirmDialog
          open
          title={`Delete "${pendingDelete.account_name}"?`}
          description="This bank or wallet account will be removed. Linked transactions will remain in your history."
          isPending={isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const target = pendingDelete;
            startTransition(async () => {
              await deleteRecordAction("Debit_Accounts", target.id);
              setPendingDelete(null);
            });
          }}
        />
      )}
    </div>
  );
}
