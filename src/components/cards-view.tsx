"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import {
  ChevronRight,
  CreditCard as CardIcon,
  Pencil,
  Plus,
  Snowflake,
  Star,
  Trash2,
  Wifi,
} from "lucide-react";
import {
  addCreditCardAction,
  deleteRecordAction,
  recordCardBillPaymentAction,
  setPrimaryCreditCardAction,
  updateCreditCardAction,
} from "@/app/actions/finance";
import {
  getCreditCardDueReminders,
  getPrimaryDebitAccount,
  getTransactionsForAsset,
} from "@/lib/finance-logic";
import { cn } from "@/lib/utils";
import type {
  CardNetwork,
  CreditCard,
  DebitAccount,
  Transaction,
} from "@/types/finance";
import {
  AssetTransactionsModal,
  type SelectedAssetMeta,
} from "./asset-transactions-modal";
import { BankLogo, BankLogoPicker } from "./ui/bank-logo";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { CurrencyAmount } from "./ui/currency";
import {
  CARD_NETWORK_OPTIONS,
  CardNetworkLogo,
  resolveCardNetwork,
} from "./ui/card-network-logo";
import {
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  Select,
} from "./ui/primitives";
import { ModalDialog } from "./ui/modal-dialog";
import { PageHero, useCommonActions } from "./ui/page-hero";
import {
  getActionErrorMessage,
  isOfflineNow,
  SaveStatusNotice,
} from "./ui/save-status";

export function CardsView({
  creditCards,
  debitAccounts,
  transactions = [],
}: {
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
  transactions?: Transaction[];
}) {
  const [selectedAsset, setSelectedAsset] = useState<SelectedAssetMeta | null>(
    null
  );
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [payingCardId, setPayingCardId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const primaryDebitId = getPrimaryDebitAccount(debitAccounts)?.id || "";
  const [paySourceAccountId, setPaySourceAccountId] = useState(primaryDebitId);
  const [pendingDelete, setPendingDelete] = useState<CreditCard | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [optimisticCards, applyOptimisticCard] = useOptimistic(
    creditCards,
    (
      state: CreditCard[],
      action:
        | { type: "pay"; cardId: string; amount: number }
        | { type: "delete"; cardId: string }
    ) => {
      if (action.type === "delete") {
        return state.filter((c) => c.id !== action.cardId);
      }
      return state.map((c) => {
        if (c.id !== action.cardId) return c;
        const nextUsed = Math.max(0, c.used_amount - action.amount);
        return {
          ...c,
          used_amount: nextUsed,
          available_balance: Math.max(0, c.credit_limit - nextUsed),
        };
      });
    }
  );

  const [cardName, setCardName] = useState("");
  const [issuer, setIssuer] = useState("");
  const [limit, setLimit] = useState("");
  const [used, setUsed] = useState("0");
  const [stmtDay, setStmtDay] = useState("5");
  const [dueDay, setDueDay] = useState("25");
  const [rewardRate, setRewardRate] = useState("0");
  const [status, setStatus] = useState<CreditCard["status"]>("ACTIVE");
  const [logoKey, setLogoKey] = useState("");
  const [cardNetwork, setCardNetwork] = useState<CardNetwork>("VISA");
  const [isPrimary, setIsPrimary] = useState(false);

  const reminders = getCreditCardDueReminders(optimisticCards);
  const reminderById = new Map(reminders.map((r) => [r.cardId, r]));
  const txCountByCardId = useMemo(
    () =>
      new Map(
        optimisticCards.map((c) => [
          c.id,
          getTransactionsForAsset(transactions, c.id).length,
        ])
      ),
    [optimisticCards, transactions]
  );

  const common = useCommonActions();

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setCardName("");
    setIssuer("");
    setLimit("");
    setUsed("0");
    setStmtDay("5");
    setDueDay("25");
    setRewardRate("0");
    setStatus("ACTIVE");
    setLogoKey("");
    setCardNetwork("VISA");
    setIsPrimary(false);
  };

  const startEdit = (card: CreditCard) => {
    setEditingId(card.id);
    setCardName(card.card_name);
    setIssuer(card.issuer);
    setLimit(String(card.credit_limit));
    setUsed(String(card.used_amount));
    setStmtDay(String(card.statement_date));
    setDueDay(String(card.due_date));
    setRewardRate(String(card.reward_rate_pct));
    setStatus(card.status);
    setLogoKey(card.logo_key || "");
    setCardNetwork(
      resolveCardNetwork(card.card_network, card.card_name, card.issuer) ||
        "OTHER"
    );
    setIsPrimary(Boolean(card.is_primary));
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
      card_name: cardName,
      issuer,
      last4: "",
      credit_limit: Number(limit),
      used_amount: Number(used) || 0,
      statement_date: Number(stmtDay),
      due_date: Number(dueDay),
      reward_rate_pct: Number(rewardRate) || 0,
      status,
      logo_key: logoKey,
      card_network: cardNetwork,
      is_primary: isPrimary,
    };

    startTransition(async () => {
      try {
        if (editingId) {
          await updateCreditCardAction(editingId, payload);
        } else {
          await addCreditCardAction(payload);
        }
        resetForm();
      } catch (err) {
        setFormError(getActionErrorMessage(err, "Failed to save credit card."));
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHero
        label="Available Credit"
        value={creditCards.reduce((s, c) => s + c.available_balance, 0)}
        stats={[
          {
            label: "Used",
            value: creditCards.reduce((s, c) => s + c.used_amount, 0),
            tone: "negative",
          },
          {
            label: "Total limit",
            value: creditCards.reduce((s, c) => s + c.credit_limit, 0),
          },
        ]}
        actions={[
          {
            label: "Add card",
            icon: Plus,
            primary: true,
            onClick: () => {
              const opening = !(showForm && !editingId);
              resetForm();
              if (opening) setShowForm(true);
            },
          },
          common.expense,
          common.transfer,
          common.more,
        ]}
      />

      <ModalDialog
        open={showForm}
        onClose={resetForm}
        disabled={isPending}
        size="xl"
        eyebrow={editingId ? "Update Card" : "Add Credit Card"}
        title={editingId ? "Edit Credit Card" : "New Credit Card"}
      >
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <FieldLabel>Bank / Card Logo</FieldLabel>
            <BankLogoPicker
              value={logoKey}
              kind="card"
              bankHint={`${issuer} ${cardName}`}
              onChange={(nextKey, bankLabel) => {
                setLogoKey(nextKey);
                if (nextKey === "amex") {
                  setCardNetwork("AMEX");
                }
                if (bankLabel && !issuer.trim()) {
                  setIssuer(bankLabel);
                }
              }}
            />
          </div>
          <div>
            <FieldLabel>Card Name</FieldLabel>
            <Input
              placeholder="e.g. Federal Imperio / HDFC Infinia"
              value={cardName}
              onChange={(e) => setCardName(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel>Issuer Bank</FieldLabel>
            <Input
              placeholder="e.g. Federal Bank"
              value={issuer}
              onChange={(e) => setIssuer(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel>Credit Limit</FieldLabel>
            <Input
              type="number"
              placeholder="500000"
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel>Current Used Amount</FieldLabel>
            <Input
              type="number"
              placeholder="0"
              value={used}
              onChange={(e) => setUsed(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Statement Day (1-31)</FieldLabel>
            <Input
              type="number"
              min={1}
              max={31}
              placeholder="5"
              value={stmtDay}
              onChange={(e) => setStmtDay(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel>Due Day (1-31)</FieldLabel>
            <Input
              type="number"
              min={1}
              max={31}
              placeholder="25"
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel>Base Reward %</FieldLabel>
            <Input
              type="number"
              step="0.1"
              placeholder="0"
              value={rewardRate}
              onChange={(e) => setRewardRate(e.target.value)}
            />
          </div>
          {editingId && (
            <div>
              <FieldLabel>Status</FieldLabel>
              <Select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as CreditCard["status"])
                }
              >
                <option value="ACTIVE">Active</option>
                <option value="FROZEN">Frozen</option>
              </Select>
            </div>
          )}
          <div className="sm:col-span-2 lg:col-span-4">
            <FieldLabel>Card Network (Visa, RuPay, Mastercard...)</FieldLabel>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {CARD_NETWORK_OPTIONS.map((net) => {
                const selected = cardNetwork === net.id;
                return (
                  <button
                    key={net.id}
                    type="button"
                    onClick={() => setCardNetwork(net.id)}
                    className={cn(
                      "flex h-11 items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium transition-all active:scale-95",
                      selected
                        ? "border-brand-500/50 bg-brand-500/15 text-foreground ring-1 ring-brand-500/30"
                        : "border-border/70 bg-background/45 text-muted-foreground hover:border-foreground/20 hover:bg-accent/60 hover:text-foreground"
                    )}
                  >
                    {net.id === "OTHER" ? (
                      <span>{net.label}</span>
                    ) : (
                      <>
                        <CardNetworkLogo network={net.id} size="sm" />
                        <span className="sr-only">{net.label}</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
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
                    Set as primary credit card
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Auto-selected by default when logging card expenses, rent,
                    and subscriptions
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
            className="sm:col-span-2 lg:col-span-4"
            isPending={isPending}
            label={
              editingId ? "Updating credit card..." : "Saving credit card..."
            }
            error={formError}
          />
          <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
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
                  ? "Update Card"
                  : "Save Card"}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {optimisticCards.length === 0 ? (
        <EmptyState
          icon={<CardIcon className="h-6 w-6" />}
          title="No Credit Cards Added"
          description="Add your credit cards to track utilization gauges, statement cycles, and due date reminders."
          action={
            <Button size="sm" onClick={() => setShowForm(true)}>
              <Plus className="h-3.5 w-3.5" /> Add Credit Card
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {optimisticCards.map((card) => {
            const pct =
              card.credit_limit > 0
                ? Math.min(100, (card.used_amount / card.credit_limit) * 100)
                : 0;
            const rem = reminderById.get(card.id);
            const isFrozen = card.status === "FROZEN";
            const displayNetwork = resolveCardNetwork(
              card.card_network,
              card.card_name,
              card.issuer
            );
            const cardTxCount = txCountByCardId.get(card.id) ?? 0;

            return (
              <Card
                key={card.id}
                className={cn(
                  "group relative flex flex-col justify-between overflow-hidden rounded-[24px] border p-4 text-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.68)] active:scale-[0.992] sm:p-5",
                  card.is_primary
                    ? "border-brand-400/55 ring-1 ring-brand-500/30"
                    : isFrozen
                      ? "border-sky-300/25 hover:border-sky-300/40"
                      : "border-white/12 hover:border-white/25"
                )}
                style={{
                  background: isFrozen
                    ? "radial-gradient(90% 130% at 15% 0%, rgba(125,211,252,0.2) 0%, transparent 65%), linear-gradient(145deg, #1b2432 0%, #111722 70%, #0b0f17 100%)"
                    : "radial-gradient(95% 135% at 18% 0%, rgba(212,62,82,0.44) 0%, transparent 62%), radial-gradient(80% 100% at 95% 100%, rgba(153,27,45,0.34) 0%, transparent 60%), linear-gradient(145deg, #3c1219 0%, #1d090d 62%, #110608 100%)",
                }}
              >
                <div
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent to-transparent",
                    isFrozen ? "via-sky-300/45" : "via-white/30"
                  )}
                />
                <button
                  type="button"
                  onClick={() =>
                    setSelectedAsset({
                      id: card.id,
                      kind: "card",
                      title: card.card_name,
                      subtitle: card.last4
                        ? `${card.issuer} · •••• ${card.last4}`
                        : card.issuer,
                      logoKey: card.logo_key,
                      bankHint: `${card.issuer} ${card.card_name}`,
                      last4: card.last4,
                      cardNetwork: displayNetwork,
                    })
                  }
                  aria-label={`View transactions for ${card.card_name}`}
                  className="block w-full cursor-pointer rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                >
                  {/* Row 1: Bank App Icon + Name + Digits + Status Pills */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <BankLogo
                        logoKey={card.logo_key}
                        hint={`${card.issuer} ${card.card_name}`}
                        kind="card"
                        size="md"
                        className="rounded-xl shadow-md ring-1 ring-white/20 transition-transform duration-200 group-hover:scale-[1.04]"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="truncate text-[15px] font-bold tracking-tight text-white">
                            {card.card_name}
                          </h3>
                          <Wifi
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 rotate-90 text-white/45"
                          />
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-white/65 tabular-nums">
                          {card.issuer}
                          {card.last4 ? ` · •••• ${card.last4}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                      {card.is_primary && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-500/35 px-2 py-0.5 text-[10px] font-semibold text-white ring-1 ring-white/25">
                          <Star className="h-2.5 w-2.5 fill-current" />
                          Primary
                        </span>
                      )}
                      {isFrozen ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/20 px-2 py-0.5 text-[10px] font-semibold text-sky-100 ring-1 ring-sky-300/30">
                          <Snowflake className="h-2.5 w-2.5" />
                          Frozen
                        </span>
                      ) : rem ? (
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1",
                            rem.urgency === "CRITICAL" ||
                              rem.urgency === "OVERDUE"
                              ? "bg-rose-500/35 text-rose-100 ring-rose-300/30"
                              : rem.urgency === "SOON"
                                ? "bg-amber-500/30 text-amber-100 ring-amber-300/30"
                                : "bg-sky-500/25 text-sky-100 ring-sky-300/30"
                          )}
                        >
                          {rem.daysLeft === 0
                            ? "Due Today"
                            : `Due in ${rem.daysLeft}d`}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2 py-0.5 text-[10px] font-semibold text-emerald-100 ring-1 ring-emerald-300/25">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                          Active
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Row 2: Used / Available Balance + Metallic Chip & Network Logo */}
                  <div className="mt-4 flex items-end justify-between gap-3 rounded-2xl border border-white/10 bg-black/20 p-3">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-white/55">
                        Current Spend
                      </span>
                      <div className="mt-0.5 flex items-baseline gap-1.5">
                        <span className="text-xl font-extrabold tracking-tight text-white tabular-nums sm:text-2xl">
                          <CurrencyAmount value={card.used_amount} />
                        </span>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-white/70 tabular-nums">
                        <span>
                          Avail{" "}
                          <span className="font-semibold text-emerald-300">
                            <CurrencyAmount value={card.available_balance} />
                          </span>
                        </span>
                        <span className="text-white/35">·</span>
                        <span>
                          Limit{" "}
                          <span className="font-medium text-white/90">
                            <CurrencyAmount value={card.credit_limit} />
                          </span>
                        </span>
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <div
                        aria-hidden="true"
                        className="relative h-5 w-7 overflow-hidden rounded-[5px] border border-amber-200/50 bg-gradient-to-br from-amber-200/85 via-amber-300/55 to-amber-500/70 shadow-inner"
                      >
                        <span className="absolute inset-x-0 top-1/2 h-[1px] -translate-y-1/2 bg-amber-950/30" />
                        <span className="absolute inset-y-0 left-1/2 w-[1px] -translate-x-1/2 bg-amber-950/30" />
                      </div>
                      {displayNetwork && displayNetwork !== "OTHER" && (
                        <CardNetworkLogo network={displayNetwork} size="sm" />
                      )}
                    </div>
                  </div>

                  {/* Row 3: Utilization Bar + Compact Billing Info */}
                  <div className="mt-3 space-y-1.5">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10 p-[1px]">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          pct >= 70
                            ? "bg-gradient-to-r from-rose-500 to-rose-300"
                            : pct >= 30
                              ? "bg-gradient-to-r from-amber-500 to-amber-300"
                              : "bg-gradient-to-r from-emerald-500 to-emerald-300"
                        )}
                        style={{
                          width: `${pct > 0 ? Math.max(3, pct) : 0}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-white/65 tabular-nums">
                      <span className="truncate">
                        {pct.toFixed(1)}% used · Bill {card.statement_date} ·
                        Due {card.due_date}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-white/90 transition-transform duration-200 group-hover:translate-x-0.5">
                        {cardTxCount} txn{cardTxCount === 1 ? "" : "s"}
                        <ChevronRight className="h-3.5 w-3.5 opacity-80" />
                      </span>
                    </div>
                  </div>
                </button>

                {/* Row 4: Slim Controls */}
                <div className="mt-3 border-t border-white/10 pt-2.5">
                  {payingCardId === card.id ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Payment amount"
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          className="h-9 min-w-[120px] flex-1 bg-black/30 text-white placeholder:text-white/45"
                        />
                        <Button
                          size="sm"
                          disabled={isPending}
                          onClick={() => {
                            const amount =
                              Number(payAmount) || card.used_amount;
                            startTransition(async () => {
                              applyOptimisticCard({
                                type: "pay",
                                cardId: card.id,
                                amount,
                              });
                              setPayingCardId(null);
                              setPayAmount("");
                              await recordCardBillPaymentAction(
                                card.id,
                                amount,
                                paySourceAccountId
                              );
                            });
                          }}
                        >
                          Pay
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-white/75 hover:bg-white/10 hover:text-white"
                          onClick={() => setPayingCardId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                      <Select
                        value={paySourceAccountId}
                        onChange={(e) => setPaySourceAccountId(e.target.value)}
                        className="h-9 bg-black/30 text-white"
                      >
                        <option value="">
                          Balance adjustment only (no bank debit)
                        </option>
                        {debitAccounts.map((a) => (
                          <option
                            key={a.id}
                            value={a.id}
                            data-bank-logo={a.logo_key || ""}
                            data-bank-hint={`${a.bank_name} ${a.account_name}`}
                            data-bank-kind="bank"
                          >
                            Debit {a.account_name} (••{a.last4})
                            {a.is_primary ? " · Primary" : ""}
                          </option>
                        ))}
                      </Select>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={card.used_amount <= 0}
                        onClick={() => {
                          setPayingCardId(card.id);
                          setPayAmount(String(card.used_amount));
                          setPaySourceAccountId(primaryDebitId);
                        }}
                        className="h-8 flex-1 rounded-full border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition hover:bg-white/15 disabled:pointer-events-none disabled:opacity-40"
                      >
                        Pay Bill
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            await setPrimaryCreditCardAction(
                              card.id,
                              !card.is_primary
                            );
                          })
                        }
                        title={
                          card.is_primary
                            ? "Primary card (click to unset)"
                            : "Set as primary card"
                        }
                        aria-label={
                          card.is_primary
                            ? "Primary card"
                            : `Set ${card.card_name} as primary card`
                        }
                        className={cn(
                          "inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors disabled:opacity-50",
                          card.is_primary
                            ? "border-brand-400/50 bg-brand-500/25 text-brand-200 hover:bg-brand-500/35"
                            : "border-white/15 bg-white/5 text-white/65 hover:bg-white/15 hover:text-white"
                        )}
                      >
                        <Star
                          className={cn(
                            "h-3.5 w-3.5",
                            card.is_primary && "fill-current"
                          )}
                        />
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            await updateCreditCardAction(card.id, {
                              ...card,
                              logo_key: card.logo_key || "",
                              status:
                                card.status === "ACTIVE" ? "FROZEN" : "ACTIVE",
                            });
                          })
                        }
                        title={
                          card.status === "ACTIVE"
                            ? "Freeze card"
                            : "Unfreeze card"
                        }
                        aria-label={
                          card.status === "ACTIVE"
                            ? `Freeze ${card.card_name}`
                            : `Unfreeze ${card.card_name}`
                        }
                        className={cn(
                          "inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors disabled:opacity-50",
                          isFrozen
                            ? "border-sky-400/50 bg-sky-400/20 text-sky-200 hover:bg-sky-400/30"
                            : "border-white/15 bg-white/5 text-white/65 hover:bg-white/15 hover:text-white"
                        )}
                      >
                        <Snowflake className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => startEdit(card)}
                        title="Edit card"
                        aria-label={`Edit ${card.card_name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/65 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => setPendingDelete(card)}
                        title="Delete card"
                        aria-label={`Delete ${card.card_name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/65 transition-colors hover:border-rose-400/50 hover:bg-rose-500/25 hover:text-rose-200 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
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
          title={`Delete "${pendingDelete.card_name}"?`}
          description="This credit card will be permanently removed. Linked transactions will remain in your history."
          isPending={isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const target = pendingDelete;
            startTransition(async () => {
              applyOptimisticCard({
                type: "delete",
                cardId: target.id,
              });
              await deleteRecordAction("Credit_Cards", target.id);
              setPendingDelete(null);
            });
          }}
        />
      )}
    </div>
  );
}
