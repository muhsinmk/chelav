"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  Pencil,
  Plus,
  Sparkles,
  Tag,
  Trash2,
} from "lucide-react";
import {
  deleteRecordAction,
  redeemGiftCardAction,
} from "@/app/actions/finance";
import { cn, formatDate, todayISO } from "@/lib/utils";
import type { CreditCard, RewardCashback, Transaction } from "@/types/finance";
import { RewardFormModal } from "./reward-form-modal";
import { BankLogo } from "./ui/bank-logo";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { CurrencyAmount } from "./ui/currency";
import { PageHero, useCommonActions } from "./ui/page-hero";
import { Badge, Button, Card, EmptyState, Input } from "./ui/primitives";
import { isOfflineNow } from "./ui/save-status";

type RewardFilter = "ALL" | RewardCashback["reward_type"];

const REWARD_THEME: Record<
  RewardCashback["reward_type"],
  {
    label: string;
    bar: string;
    glow: string;
    chip: string;
    iconBg: string;
    icon: typeof Gift;
  }
> = {
  GIFT_CARD: {
    label: "Gift Card",
    bar: "from-amber-500 to-violet-400",
    glow: "from-amber-500/18 via-violet-500/5 to-transparent",
    chip: "border-amber-500/25 bg-amber-500/12 text-amber-500 dark:text-amber-400",
    iconBg: "border-amber-500/25 bg-amber-500/12 text-amber-500",
    icon: Gift,
  },
  CASHBACK: {
    label: "Cashback",
    bar: "from-emerald-500 to-teal-400",
    glow: "from-emerald-500/18 via-teal-500/5 to-transparent",
    chip: "border-emerald-500/25 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    iconBg: "border-emerald-500/25 bg-emerald-500/12 text-emerald-500",
    icon: Sparkles,
  },
  REWARD_POINTS: {
    label: "Reward Points",
    bar: "from-cyan-500 to-sky-400",
    glow: "from-cyan-500/18 via-sky-500/5 to-transparent",
    chip: "border-cyan-500/25 bg-cyan-500/12 text-cyan-600 dark:text-cyan-400",
    iconBg: "border-cyan-500/25 bg-cyan-500/12 text-cyan-500",
    icon: Tag,
  },
};

export function RewardsView({
  rewards,
  creditCards,
  transactions,
}: {
  rewards: RewardCashback[];
  creditCards: CreditCard[];
  transactions: Transaction[];
}) {
  const [filter, setFilter] = useState<RewardFilter>("ALL");
  const [showModal, setShowModal] = useState(false);
  const [editingReward, setEditingReward] = useState<RewardCashback | null>(
    null
  );
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [redeemAmount, setRedeemAmount] = useState("");
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<RewardCashback | null>(
    null
  );
  const [revealedPins, setRevealedPins] = useState<Record<string, boolean>>({});
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const today = todayISO();
  const totalSaved = rewards.reduce((s, r) => s + r.reward_value, 0);
  const activeGiftBalance = rewards
    .filter((r) => r.reward_type === "GIFT_CARD" && r.status === "ACTIVE")
    .reduce((s, r) => s + r.gift_card_balance, 0);

  const common = useCommonActions();

  const counts = useMemo(() => {
    let gift = 0;
    let cashback = 0;
    let points = 0;
    for (const r of rewards) {
      if (r.reward_type === "GIFT_CARD") gift += 1;
      else if (r.reward_type === "CASHBACK") cashback += 1;
      else points += 1;
    }
    return { all: rewards.length, gift, cashback, points };
  }, [rewards]);

  const visibleRewards = useMemo(
    () =>
      filter === "ALL"
        ? rewards
        : rewards.filter((r) => r.reward_type === filter),
    [rewards, filter]
  );

  const openAddModal = (defaultType?: RewardCashback["reward_type"]) => {
    setEditingReward(
      defaultType
        ? ({
            id: "",
            date: today,
            reward_type: defaultType,
            source_brand: "",
            transaction_id: "",
            card_id: "",
            gross_spend: 0,
            reward_value: 0,
            net_effective_spend: 0,
            gift_card_balance: 0,
            expiry_date: "",
            status: "ACTIVE",
            notes: "",
          } satisfies RewardCashback)
        : null
    );
    setShowModal(true);
  };

  const handleCopy = (key: string, text: string) => {
    if (!text) return;
    try {
      const p = navigator.clipboard?.writeText(text);
      if (p) {
        void p
          .then(() => {
            setCopiedField(key);
            setTimeout(() => {
              setCopiedField((prev) => (prev === key ? null : prev));
            }, 1500);
          })
          .catch(() => {});
      }
    } catch {
      // Clipboard API unavailable in this context
    }
  };

  const isCreatingWithPreset =
    editingReward !== null && editingReward.id === "";

  return (
    <div className="space-y-4 sm:space-y-5">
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
            onClick: () => openAddModal(filter === "ALL" ? undefined : filter),
          },
          common.income,
          common.expense,
          common.more,
        ]}
      />

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="glass inline-flex flex-wrap items-center gap-1 rounded-full p-1"
          role="tablist"
          aria-label="Filter rewards"
        >
          {(
            [
              ["ALL", `All (${counts.all})`],
              ["GIFT_CARD", `Gift Cards (${counts.gift})`],
              ["CASHBACK", `Cashback (${counts.cashback})`],
              ["REWARD_POINTS", `Points (${counts.points})`],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              role="tab"
              aria-selected={filter === val}
              onClick={() => setFilter(val)}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-medium transition-all",
                filter === val
                  ? "btn-red"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {visibleRewards.length === 0 ? (
        <EmptyState
          icon={<Gift className="h-6 w-6" />}
          title={
            rewards.length === 0
              ? "No Rewards or Gift Cards Logged"
              : "No Matching Rewards"
          }
          description="Log cashback, reward point redemptions, and track gift cards with code, PIN, and expiry dates."
          action={
            <Button
              size="sm"
              onClick={() =>
                openAddModal(filter === "ALL" ? "GIFT_CARD" : filter)
              }
            >
              <Plus className="h-3.5 w-3.5" />
              {filter === "GIFT_CARD"
                ? "Add Gift Card"
                : "Log Reward / Gift Card"}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {visibleRewards.map((r) => {
            const linkedCard = creditCards.find((c) => c.id === r.card_id);
            const theme = REWARD_THEME[r.reward_type];
            const TypeIcon = theme.icon;
            const isGiftCard = r.reward_type === "GIFT_CARD";
            const isExpired =
              Boolean(r.expiry_date) &&
              r.expiry_date < today &&
              r.status === "ACTIVE";
            const canRedeem =
              isGiftCard &&
              r.status === "ACTIVE" &&
              r.gift_card_balance > 0 &&
              !isExpired;
            const pinRevealed = Boolean(revealedPins[r.id]);

            return (
              <Card
                key={r.id}
                className="glass group relative flex flex-col justify-between overflow-hidden rounded-[22px] border-border/75 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/20 hover:shadow-[0_14px_34px_-14px_rgba(0,0,0,0.55)]"
              >
                <div
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute -right-10 -top-10 h-28 w-36 rounded-full bg-gradient-to-br blur-2xl transition-opacity duration-300 group-hover:opacity-100",
                    theme.glow
                  )}
                />
                <div
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r opacity-75",
                    theme.bar
                  )}
                />

                <div className="relative space-y-3">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {linkedCard ? (
                        <BankLogo
                          logoKey={linkedCard.logo_key}
                          hint={`${linkedCard.issuer} ${linkedCard.card_name}`}
                          kind="card"
                          size="sm"
                          className="rounded-xl shadow-sm ring-1 ring-white/10 transition-transform duration-200 group-hover:scale-[1.04]"
                        />
                      ) : (
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border shadow-sm",
                            theme.iconBg
                          )}
                        >
                          <TypeIcon className="h-4 w-4" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <h3 className="truncate text-[15px] font-bold tracking-tight text-foreground">
                          {r.source_brand}
                        </h3>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none",
                              theme.chip
                            )}
                          >
                            {theme.label}
                          </span>
                          <span className="truncate text-[11px] text-muted-foreground">
                            {formatDate(r.date)}
                            {linkedCard ? ` · ${linkedCard.card_name}` : ""}
                          </span>
                        </div>
                      </div>
                    </div>
                    <Badge tone="success" className="shrink-0 tabular-nums">
                      <CurrencyAmount value={r.reward_value} prefix="+" />
                    </Badge>
                  </div>

                  {/* Gift Card Balance & Credentials Vault */}
                  {isGiftCard && (
                    <div className="space-y-2 rounded-2xl border border-foreground/[0.07] bg-gradient-to-br from-foreground/[0.04] via-background/45 to-background/70 p-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="min-w-0">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Balance
                          </span>
                          <p className="mt-0.5 truncate text-base font-extrabold tracking-tight tabular-nums text-foreground">
                            <CurrencyAmount value={r.gift_card_balance} />
                          </p>
                        </div>
                        <div className="min-w-0 border-l border-border/60 pl-3">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Expiry
                          </span>
                          <p
                            className={cn(
                              "mt-0.5 truncate text-xs font-bold tabular-nums",
                              isExpired ? "text-rose-400" : "text-foreground"
                            )}
                          >
                            {r.expiry_date
                              ? `${formatDate(r.expiry_date)}${isExpired ? " (Expired)" : ""}`
                              : "No expiry"}
                          </p>
                        </div>
                      </div>

                      {(r.voucher_code || r.voucher_pin) && (
                        <div className="space-y-1.5 border-t border-border/60 pt-2 text-[11px]">
                          {r.voucher_code && (
                            <div className="flex items-center justify-between gap-2 rounded-xl bg-background/60 px-2.5 py-1.5">
                              <span className="shrink-0 text-muted-foreground">
                                Code
                              </span>
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span className="truncate font-mono font-semibold text-foreground">
                                  {r.voucher_code}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopy(
                                      `code:${r.id}`,
                                      r.voucher_code || ""
                                    )
                                  }
                                  title="Copy voucher code"
                                  aria-label="Copy voucher code"
                                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
                                >
                                  {copiedField === `code:${r.id}` ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                              </div>
                            </div>
                          )}

                          {r.voucher_pin && (
                            <div className="flex items-center justify-between gap-2 rounded-xl bg-background/60 px-2.5 py-1.5">
                              <span className="inline-flex shrink-0 items-center gap-1 text-muted-foreground">
                                <KeyRound className="h-3 w-3" />
                                PIN
                              </span>
                              <div className="flex min-w-0 items-center gap-1">
                                <span className="truncate font-mono font-semibold text-foreground">
                                  {pinRevealed ? r.voucher_pin : "••••••"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedPins((prev) => ({
                                      ...prev,
                                      [r.id]: !prev[r.id],
                                    }))
                                  }
                                  title={
                                    pinRevealed ? "Hide PIN" : "Reveal PIN"
                                  }
                                  aria-label={
                                    pinRevealed ? "Hide PIN" : "Reveal PIN"
                                  }
                                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
                                >
                                  {pinRevealed ? (
                                    <EyeOff className="h-3 w-3" />
                                  ) : (
                                    <Eye className="h-3 w-3" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopy(
                                      `pin:${r.id}`,
                                      r.voucher_pin || ""
                                    )
                                  }
                                  title="Copy PIN"
                                  aria-label="Copy PIN"
                                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
                                >
                                  {copiedField === `pin:${r.id}` ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {r.gross_spend > 0 && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-background/45 px-3 py-2 text-[11px] tabular-nums">
                      <span className="text-muted-foreground">
                        Spend <CurrencyAmount value={r.gross_spend} />
                      </span>
                      <span className="font-semibold text-foreground">
                        Net <CurrencyAmount value={r.net_effective_spend} />
                      </span>
                    </div>
                  )}

                  {r.notes && (
                    <p className="line-clamp-2 text-[11px] text-muted-foreground">
                      {r.notes}
                    </p>
                  )}
                </div>

                {/* Uniform Bottom Action Footer */}
                <div className="relative mt-3 border-t border-border/55 pt-2.5">
                  {canRedeem && redeemingId === r.id ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="number"
                          step="0.01"
                          min="0.01"
                          max={r.gift_card_balance}
                          placeholder="Amount spent"
                          value={redeemAmount}
                          onChange={(e) => {
                            setRedeemAmount(e.target.value);
                            setRedeemError(null);
                          }}
                          className="h-9 min-w-0 flex-1 text-xs"
                        />
                        <Button
                          size="sm"
                          className="h-9 rounded-xl px-3"
                          disabled={isPending}
                          onClick={() => {
                            if (isOfflineNow()) {
                              setRedeemError("Reconnect to redeem.");
                              return;
                            }
                            const amt =
                              Number(redeemAmount) || r.gift_card_balance;
                            if (!(amt > 0)) {
                              setRedeemError("Enter valid amount.");
                              return;
                            }
                            startTransition(async () => {
                              try {
                                await redeemGiftCardAction(r.id, amt);
                                setRedeemingId(null);
                                setRedeemAmount("");
                                setRedeemError(null);
                              } catch {
                                setRedeemError("Could not redeem balance.");
                              }
                            });
                          }}
                        >
                          Spend
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-9 rounded-xl px-2.5"
                          onClick={() => {
                            setRedeemingId(null);
                            setRedeemError(null);
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                      {redeemError && (
                        <p className="text-[11px] text-destructive">
                          {redeemError}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      {canRedeem ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9 flex-1 rounded-xl border-amber-500/30 bg-amber-500/[0.08] font-semibold text-foreground hover:border-amber-500/50 hover:bg-amber-500/15"
                          onClick={() => {
                            setRedeemingId(r.id);
                            setRedeemAmount(String(r.gift_card_balance));
                            setRedeemError(null);
                          }}
                        >
                          Redeem Balance
                        </Button>
                      ) : (
                        <Badge
                          tone={
                            isExpired || r.status === "EXPIRED"
                              ? "danger"
                              : r.status === "REDEEMED"
                                ? "neutral"
                                : "success"
                          }
                          className="h-7 px-2.5"
                        >
                          {isExpired
                            ? "Expired"
                            : r.status === "REDEEMED"
                              ? "Redeemed"
                              : r.status === "EXPIRED"
                                ? "Expired"
                                : "Credited"}
                        </Badge>
                      )}

                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-9 w-9 rounded-xl hover:border-foreground/25"
                          disabled={isPending}
                          onClick={() => {
                            setEditingReward(r);
                            setShowModal(true);
                          }}
                          title="Edit reward"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-9 w-9 rounded-xl hover:border-destructive/40 hover:bg-destructive/10"
                          disabled={isPending}
                          onClick={() => setPendingDelete(r)}
                          title="Delete reward"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {showModal && (
        <RewardFormModal
          key={editingReward?.id || editingReward?.reward_type || "new"}
          open
          onClose={() => {
            setShowModal(false);
            setEditingReward(null);
          }}
          creditCards={creditCards}
          transactions={transactions}
          editingReward={isCreatingWithPreset ? null : editingReward}
          prefill={
            isCreatingWithPreset && editingReward
              ? { rewardType: editingReward.reward_type }
              : undefined
          }
        />
      )}

      {pendingDelete && (
        <ConfirmDialog
          open
          title={`Delete reward "${pendingDelete.source_brand}"?`}
          description="This reward or gift card entry will be permanently deleted."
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
