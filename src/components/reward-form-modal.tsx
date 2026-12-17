"use client";

import { useState, useTransition } from "react";
import { Eye, EyeOff, Gift, KeyRound, Sparkles, Tag } from "lucide-react";
import { addRewardAction, updateRewardAction } from "@/app/actions/finance";
import { getPrimaryCreditCard } from "@/lib/finance-logic";
import { cn, formatCurrency, todayISO } from "@/lib/utils";
import type { CreditCard, RewardCashback, Transaction } from "@/types/finance";
import { DatePicker } from "./ui/date-picker";
import { ModalDialog } from "./ui/modal-dialog";
import { Button, FieldLabel, Input, Select } from "./ui/primitives";
import {
  getActionErrorMessage,
  isOfflineNow,
  SaveStatusNotice,
} from "./ui/save-status";

export interface RewardPrefill {
  date?: string;
  rewardType?: RewardCashback["reward_type"];
  brand?: string;
  transactionId?: string;
  transactionLabel?: string;
  cardId?: string;
  grossSpend?: number;
  notes?: string;
}

const REWARD_TYPES: Array<{
  value: RewardCashback["reward_type"];
  label: string;
  icon: typeof Gift;
}> = [
  { value: "CASHBACK", label: "Cashback", icon: Sparkles },
  { value: "REWARD_POINTS", label: "Points", icon: Tag },
  { value: "GIFT_CARD", label: "Gift Card", icon: Gift },
];

export function RewardFormModal({
  open,
  onClose,
  creditCards,
  transactions = [],
  editingReward = null,
  prefill,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  creditCards: CreditCard[];
  transactions?: Transaction[];
  editingReward?: RewardCashback | null;
  prefill?: RewardPrefill;
  onSaved?: () => void;
}) {
  const primaryCardId = getPrimaryCreditCard(creditCards)?.id || "";
  const [isPending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [showPin, setShowPin] = useState(false);

  const [date, setDate] = useState(
    editingReward?.date || prefill?.date || todayISO()
  );
  const [rewardType, setRewardType] = useState<RewardCashback["reward_type"]>(
    editingReward?.reward_type ?? prefill?.rewardType ?? "CASHBACK"
  );
  const [brand, setBrand] = useState(
    editingReward?.source_brand ?? prefill?.brand ?? ""
  );
  const [txId, setTxId] = useState(
    editingReward?.transaction_id ?? prefill?.transactionId ?? ""
  );
  const [cardId, setCardId] = useState(
    editingReward?.card_id ?? prefill?.cardId ?? primaryCardId
  );
  const [grossSpend, setGrossSpend] = useState(
    editingReward?.gross_spend
      ? String(editingReward.gross_spend)
      : prefill?.grossSpend
        ? String(prefill.grossSpend)
        : ""
  );
  const [rewardValue, setRewardValue] = useState(
    editingReward ? String(editingReward.reward_value) : ""
  );
  const [gcBalance, setGcBalance] = useState(
    editingReward?.gift_card_balance
      ? String(editingReward.gift_card_balance)
      : ""
  );
  const [voucherCode, setVoucherCode] = useState(
    editingReward?.voucher_code ?? ""
  );
  const [voucherPin, setVoucherPin] = useState(
    editingReward?.voucher_pin ?? ""
  );
  const [expiryDate, setExpiryDate] = useState(
    editingReward?.expiry_date ?? ""
  );
  const [status, setStatus] = useState<RewardCashback["status"]>(
    editingReward?.status ?? "ACTIVE"
  );
  const [notes, setNotes] = useState(
    editingReward?.notes ?? prefill?.notes ?? ""
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending) return;
    if (isOfflineNow()) {
      setFormError(
        "You appear to be offline. Reconnect to the internet and try again."
      );
      return;
    }
    if (!brand.trim()) {
      setFormError("Please enter a source or brand name.");
      return;
    }
    const parsedValue = Number(rewardValue);
    if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
      setFormError("Please enter a valid positive reward or gift card value.");
      return;
    }

    setFormError(null);
    const payload = {
      date,
      reward_type: rewardType,
      source_brand: brand.trim(),
      transaction_id: txId,
      card_id: cardId,
      gross_spend: Number(grossSpend) || 0,
      reward_value: parsedValue,
      gift_card_balance:
        rewardType === "GIFT_CARD"
          ? gcBalance.trim() !== ""
            ? Math.max(0, Number(gcBalance) || 0)
            : parsedValue
          : 0,
      voucher_code: rewardType === "GIFT_CARD" ? voucherCode.trim() : "",
      voucher_pin: rewardType === "GIFT_CARD" ? voucherPin.trim() : "",
      expiry_date: expiryDate,
      status,
      notes: notes.trim(),
    };

    startTransition(async () => {
      try {
        if (editingReward) {
          await updateRewardAction(editingReward.id, payload);
        } else {
          await addRewardAction(payload);
        }
        onSaved?.();
        onClose();
      } catch (err) {
        setFormError(getActionErrorMessage(err, "Failed to save reward."));
      }
    });
  };

  const hasPrefillTxOption =
    Boolean(prefill?.transactionId) &&
    !transactions.some((t) => t.id === prefill?.transactionId);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      disabled={isPending}
      size="lg"
      eyebrow={editingReward ? "Update Reward" : "Reward & Gift Card"}
      title={
        editingReward
          ? "Edit Reward / Gift Card"
          : "Log Cashback, Points, or Gift Card"
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div
          role="tablist"
          aria-label="Reward type"
          className="glass grid grid-cols-3 gap-1 rounded-[20px] p-1 sm:rounded-full"
        >
          {REWARD_TYPES.map((item) => {
            const Icon = item.icon;
            const active = rewardType === item.value;
            return (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRewardType(item.value)}
                className={cn(
                  "inline-flex items-center justify-center gap-1.5 rounded-[14px] py-2 text-xs font-semibold transition-all sm:rounded-full",
                  active
                    ? "btn-red shadow-sm"
                    : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <FieldLabel>Date</FieldLabel>
            <DatePicker value={date} onChange={setDate} required />
          </div>
          <div>
            <FieldLabel>
              {rewardType === "GIFT_CARD"
                ? "Brand / Merchant"
                : "Source / Brand"}
            </FieldLabel>
            <Input
              placeholder={
                rewardType === "GIFT_CARD"
                  ? "e.g. Amazon Pay, Flipkart, Myntra"
                  : "e.g. Swiggy, CRED, Amazon"
              }
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel>
              {rewardType === "GIFT_CARD"
                ? "Gift Card Value"
                : "Reward / Cashback Value"}
            </FieldLabel>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              value={rewardValue}
              onChange={(e) => setRewardValue(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel>Linked Credit Card</FieldLabel>
            <Select value={cardId} onChange={(e) => setCardId(e.target.value)}>
              <option value="">Optional</option>
              {creditCards.map((c) => (
                <option
                  key={c.id}
                  value={c.id}
                  data-bank-logo={c.logo_key || ""}
                  data-bank-hint={`${c.issuer} ${c.card_name}`}
                  data-bank-kind="card"
                >
                  {c.card_name}
                  {c.last4 ? ` (••${c.last4})` : ""}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel>Linked Transaction</FieldLabel>
            <Select value={txId} onChange={(e) => setTxId(e.target.value)}>
              <option value="">Optional</option>
              {hasPrefillTxOption && prefill?.transactionId && (
                <option value={prefill.transactionId}>
                  {prefill.transactionLabel || "Just saved transaction"}
                </option>
              )}
              {transactions.slice(0, 25).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.date} · {t.category} ({formatCurrency(t.amount)})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel>Gross Spend (Optional)</FieldLabel>
            <Input
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              value={grossSpend}
              onChange={(e) => setGrossSpend(e.target.value)}
            />
          </div>
        </div>

        {rewardType === "GIFT_CARD" && (
          <div className="space-y-3 rounded-2xl border border-amber-500/25 bg-amber-500/[0.05] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-500 dark:text-amber-400">
              <KeyRound className="h-3.5 w-3.5" />
              Gift Card Credentials &amp; Validity
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel>Voucher / Card Code</FieldLabel>
                <Input
                  placeholder="e.g. ABCD-1234-EFGH-5678"
                  value={voucherCode}
                  onChange={(e) => setVoucherCode(e.target.value)}
                  className="font-mono text-xs sm:text-sm"
                />
              </div>
              <div>
                <FieldLabel>PIN / Password (Optional)</FieldLabel>
                <div className="relative">
                  <Input
                    type={showPin ? "text" : "password"}
                    autoComplete="off"
                    placeholder="e.g. 6-digit PIN or password"
                    value={voucherPin}
                    onChange={(e) => setVoucherPin(e.target.value)}
                    className="pr-10 font-mono text-xs sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-label={showPin ? "Hide PIN" : "Show PIN"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground"
                  >
                    {showPin ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
              <div>
                <FieldLabel>Remaining Balance</FieldLabel>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Defaults to full value"
                  value={gcBalance}
                  onChange={(e) => setGcBalance(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>Expiry Date (Optional)</FieldLabel>
                <DatePicker
                  value={expiryDate}
                  onChange={setExpiryDate}
                  placeholder="No Expiry"
                  allowClear
                />
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <FieldLabel>Notes (Optional)</FieldLabel>
            <Input
              placeholder="Offer details, terms, or source"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          {editingReward && (
            <div>
              <FieldLabel>Status</FieldLabel>
              <Select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as RewardCashback["status"])
                }
              >
                <option value="ACTIVE">Active</option>
                <option value="REDEEMED">Redeemed</option>
                <option value="EXPIRED">Expired</option>
              </Select>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/50 px-3.5 py-2 text-xs tabular-nums">
          <span className="text-muted-foreground">Net Effective Spend</span>
          <strong className="font-bold text-foreground">
            {formatCurrency(
              Math.max(
                0,
                (Number(grossSpend) || 0) - (Number(rewardValue) || 0)
              )
            )}
          </strong>
        </div>

        <SaveStatusNotice
          isPending={isPending}
          label={editingReward ? "Updating reward..." : "Saving reward..."}
          error={formError}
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
              : editingReward
                ? "Update Reward"
                : rewardType === "GIFT_CARD"
                  ? "Save Gift Card"
                  : "Save Reward"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
