"use client";

import { useState, useTransition } from "react";
import { Gift, Pencil, Plus, Trash2 } from "lucide-react";
import {
  addRewardAction,
  deleteRecordAction,
  redeemGiftCardAction,
  updateRewardAction,
} from "@/app/actions/finance";
import { getPrimaryCreditCard } from "@/lib/finance-logic";
import { formatCurrency, formatDate, todayISO } from "@/lib/utils";
import type { CreditCard, RewardCashback, Transaction } from "@/types/finance";
import { BankLogo } from "./ui/bank-logo";
import { DatePicker } from "./ui/date-picker";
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
import { PageHero, useCommonActions } from "./ui/page-hero";
import { ConfirmDialog } from "./ui/confirm-dialog";
import {
  getActionErrorMessage,
  isOfflineNow,
  SaveStatusNotice,
} from "./ui/save-status";

export function RewardsView({
  rewards,
  creditCards,
  transactions,
}: {
  rewards: RewardCashback[];
  creditCards: CreditCard[];
  transactions: Transaction[];
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [redeemAmount, setRedeemAmount] = useState("");
  const [pendingDelete, setPendingDelete] = useState<RewardCashback | null>(
    null
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [date, setDate] = useState(todayISO());
  const [rewardType, setRewardType] =
    useState<RewardCashback["reward_type"]>("CASHBACK");
  const [brand, setBrand] = useState("");
  const [txId, setTxId] = useState("");
  const primaryCardId = getPrimaryCreditCard(creditCards)?.id || "";
  const [cardId, setCardId] = useState(primaryCardId);
  const [grossSpend, setGrossSpend] = useState("");
  const [rewardValue, setRewardValue] = useState("");
  const [gcBalance, setGcBalance] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [status, setStatus] = useState<RewardCashback["status"]>("ACTIVE");
  const [notes, setNotes] = useState("");

  const totalSaved = rewards.reduce((s, r) => s + r.reward_value, 0);
  const activeGiftBalance = rewards
    .filter((r) => r.reward_type === "GIFT_CARD" && r.status === "ACTIVE")
    .reduce((s, r) => s + r.gift_card_balance, 0);

  const common = useCommonActions();

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setDate(todayISO());
    setRewardType("CASHBACK");
    setBrand("");
    setTxId("");
    setCardId(primaryCardId);
    setGrossSpend("");
    setRewardValue("");
    setGcBalance("");
    setExpiryDate("");
    setStatus("ACTIVE");
    setNotes("");
    setFormError(null);
  };

  const startEdit = (r: RewardCashback) => {
    setEditingId(r.id);
    setDate(r.date || todayISO());
    setRewardType(r.reward_type);
    setBrand(r.source_brand);
    setTxId(r.transaction_id);
    setCardId(r.card_id);
    setGrossSpend(r.gross_spend ? String(r.gross_spend) : "");
    setRewardValue(String(r.reward_value));
    setGcBalance(r.gift_card_balance ? String(r.gift_card_balance) : "");
    setExpiryDate(r.expiry_date);
    setStatus(r.status);
    setNotes(r.notes);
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
      date,
      reward_type: rewardType,
      source_brand: brand,
      transaction_id: txId,
      card_id: cardId,
      gross_spend: Number(grossSpend) || 0,
      reward_value: Number(rewardValue),
      gift_card_balance: Number(gcBalance) || 0,
      expiry_date: expiryDate,
      status,
      notes,
    };

    startTransition(async () => {
      try {
        if (editingId) {
          await updateRewardAction(editingId, payload);
        } else {
          await addRewardAction(payload);
        }
        resetForm();
      } catch (err) {
        setFormError(getActionErrorMessage(err, "Failed to save reward."));
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHero
        label="Total Saved"
        value={totalSaved}
        stats={[
          {
            label: "Gift card balance",
            value: activeGiftBalance,
            tone: "positive",
          },
          {
            label: "Gross spend",
            value: rewards.reduce((s, r) => s + r.gross_spend, 0),
          },
        ]}
        actions={[
          {
            label: "Add reward",
            icon: Plus,
            primary: true,
            onClick: () => {
              const opening = !(showForm && !editingId);
              resetForm();
              if (opening) setShowForm(true);
            },
          },
          common.income,
          common.expense,
          common.more,
        ]}
      />

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>
              {editingId
                ? "Edit Reward / Gift Card"
                : "Log Cashback, Points Value, or Gift Card"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div>
                <FieldLabel>Date</FieldLabel>
                <DatePicker value={date} onChange={setDate} required />
              </div>
              <div>
                <FieldLabel>Reward Type</FieldLabel>
                <Select
                  value={rewardType}
                  onChange={(e) =>
                    setRewardType(
                      e.target.value as RewardCashback["reward_type"]
                    )
                  }
                >
                  <option value="CASHBACK">Cashback</option>
                  <option value="REWARD_POINTS">Reward Points Value</option>
                  <option value="GIFT_CARD">Brand Gift Card</option>
                </Select>
              </div>
              <div>
                <FieldLabel>Source / Brand</FieldLabel>
                <Input
                  placeholder="e.g. Amazon Pay"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>Linked Credit Card</FieldLabel>
                <Select
                  value={cardId}
                  onChange={(e) => setCardId(e.target.value)}
                >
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
                  {transactions.slice(0, 25).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.date} · {t.category} ({formatCurrency(t.amount)})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel>Gross Spend</FieldLabel>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={grossSpend}
                  onChange={(e) => setGrossSpend(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>Reward / Cashback Value</FieldLabel>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={rewardValue}
                  onChange={(e) => setRewardValue(e.target.value)}
                  required
                />
              </div>
              {rewardType === "GIFT_CARD" ? (
                <>
                  <div>
                    <FieldLabel>Gift Card Balance</FieldLabel>
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="Remaining balance"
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
                </>
              ) : (
                <div>
                  <FieldLabel>Notes</FieldLabel>
                  <Input
                    placeholder="Optional memo"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              )}
              {editingId && (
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
              <SaveStatusNotice
                className="sm:col-span-2 lg:col-span-4"
                isPending={isPending}
                label={editingId ? "Updating reward..." : "Saving reward..."}
                error={formError}
              />
              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs text-muted-foreground tabular-nums">
                  Net Effective Spend:{" "}
                  <strong className="text-foreground">
                    {formatCurrency(
                      Math.max(
                        0,
                        (Number(grossSpend) || 0) - (Number(rewardValue) || 0)
                      )
                    )}
                  </strong>
                </span>
                <div className="flex gap-2">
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
                        ? "Update Reward"
                        : "Save Reward"}
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {rewards.length === 0 ? (
        <EmptyState
          icon={<Gift className="h-6 w-6" />}
          title="No Rewards or Gift Cards Logged"
          description="Log cashback, reward point redemptions, and track remaining gift card balances."
          action={
            <Button size="sm" onClick={() => setShowForm(true)}>
              <Plus className="h-3.5 w-3.5" /> Log Reward / Gift Card
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rewards.map((r) => {
            const linkedCard = creditCards.find((c) => c.id === r.card_id);
            return (
              <Card key={r.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {linkedCard ? (
                      <BankLogo
                        logoKey={linkedCard.logo_key}
                        hint={`${linkedCard.issuer} ${linkedCard.card_name}`}
                        kind="card"
                        size="md"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground/[0.07] text-emerald-400">
                        <Gift className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <CardTitle className="truncate">
                        {r.source_brand}
                      </CardTitle>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatDate(r.date)} · {r.reward_type.replace("_", " ")}
                        {linkedCard
                          ? ` · ${linkedCard.card_name}${linkedCard.last4 ? ` (••${linkedCard.last4})` : ""}`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {r.status !== "ACTIVE" && (
                      <Badge tone="neutral">{r.status}</Badge>
                    )}
                    <Badge tone="success">
                      +{formatCurrency(r.reward_value)}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {r.gross_spend > 0 && (
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-muted-foreground">
                        Gross Spend: {formatCurrency(r.gross_spend)}
                      </span>
                      <span className="font-semibold text-foreground tabular-nums">
                        Net Effective: {formatCurrency(r.net_effective_spend)}
                      </span>
                    </div>
                  )}
                  {r.reward_type === "GIFT_CARD" && (
                    <div className="flex flex-wrap justify-between gap-2 rounded-lg bg-muted/50 px-2.5 py-1.5">
                      <span>
                        Balance:{" "}
                        <strong>{formatCurrency(r.gift_card_balance)}</strong>
                      </span>
                      <span>
                        Exp:{" "}
                        {r.expiry_date ? formatDate(r.expiry_date) : "None"}
                      </span>
                    </div>
                  )}

                  {r.reward_type === "GIFT_CARD" &&
                  r.status === "ACTIVE" &&
                  r.gift_card_balance > 0 &&
                  redeemingId === r.id ? (
                    <div className="flex flex-wrap gap-2">
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="Amount spent"
                        value={redeemAmount}
                        onChange={(e) => setRedeemAmount(e.target.value)}
                        className="min-w-[120px] flex-1"
                      />
                      <Button
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            await redeemGiftCardAction(
                              r.id,
                              Number(redeemAmount) || r.gift_card_balance
                            );
                            setRedeemingId(null);
                            setRedeemAmount("");
                          })
                        }
                      >
                        Spend
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setRedeemingId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 border-t border-border pt-2">
                      {r.reward_type === "GIFT_CARD" &&
                        r.status === "ACTIVE" &&
                        r.gift_card_balance > 0 && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1"
                            onClick={() => {
                              setRedeemingId(r.id);
                              setRedeemAmount(String(r.gift_card_balance));
                            }}
                          >
                            Redeem Balance
                          </Button>
                        )}
                      <div className="ml-auto flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={isPending}
                          onClick={() => startEdit(r)}
                          title="Edit reward"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={isPending}
                          onClick={() => setPendingDelete(r)}
                          title="Delete reward"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {pendingDelete && (
        <ConfirmDialog
          open
          title={`Delete reward "${pendingDelete.source_brand}"?`}
          description="This reward or cashback entry will be permanently deleted."
          isPending={isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const target = pendingDelete;
            startTransition(async () => {
              await deleteRecordAction("Rewards_Cashback", target.id);
              setPendingDelete(null);
            });
          }}
        />
      )}
    </div>
  );
}
