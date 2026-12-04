"use client";

import { useState, useTransition } from "react";
import {
  CreditCard as CardIcon,
  Pencil,
  Plus,
  Snowflake,
  Trash2,
} from "lucide-react";
import {
  addCreditCardAction,
  deleteRecordAction,
  recordCardBillPaymentAction,
  updateCreditCardAction,
} from "@/app/actions/finance";
import { getCreditCardDueReminders } from "@/lib/finance-logic";
import { formatCurrency } from "@/lib/utils";
import type { CreditCard, DebitAccount } from "@/types/finance";
import { BankLogo, BankLogoPicker } from "./ui/bank-logo";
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

export function CardsView({
  creditCards,
  debitAccounts,
}: {
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [payingCardId, setPayingCardId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [paySourceAccountId, setPaySourceAccountId] = useState(
    debitAccounts[0]?.id || ""
  );
  const [isPending, startTransition] = useTransition();

  const [cardName, setCardName] = useState("");
  const [issuer, setIssuer] = useState("");
  const [last4, setLast4] = useState("");
  const [limit, setLimit] = useState("");
  const [used, setUsed] = useState("0");
  const [stmtDay, setStmtDay] = useState("5");
  const [dueDay, setDueDay] = useState("25");
  const [rewardRate, setRewardRate] = useState("2");
  const [status, setStatus] = useState<CreditCard["status"]>("ACTIVE");
  const [logoKey, setLogoKey] = useState("");

  const reminders = getCreditCardDueReminders(creditCards);
  const reminderById = new Map(reminders.map((r) => [r.cardId, r]));

  const common = useCommonActions();

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setCardName("");
    setIssuer("");
    setLast4("");
    setLimit("");
    setUsed("0");
    setStmtDay("5");
    setDueDay("25");
    setRewardRate("2");
    setStatus("ACTIVE");
    setLogoKey("");
  };

  const startEdit = (card: CreditCard) => {
    setEditingId(card.id);
    setCardName(card.card_name);
    setIssuer(card.issuer);
    setLast4(card.last4);
    setLimit(String(card.credit_limit));
    setUsed(String(card.used_amount));
    setStmtDay(String(card.statement_date));
    setDueDay(String(card.due_date));
    setRewardRate(String(card.reward_rate_pct));
    setStatus(card.status);
    setLogoKey(card.logo_key || "");
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      card_name: cardName,
      issuer,
      last4,
      credit_limit: Number(limit),
      used_amount: Number(used) || 0,
      statement_date: Number(stmtDay),
      due_date: Number(dueDay),
      reward_rate_pct: Number(rewardRate) || 0,
      status,
      logo_key: logoKey,
    };

    startTransition(async () => {
      if (editingId) {
        await updateCreditCardAction(editingId, payload);
      } else {
        await addCreditCardAction(payload);
      }
      resetForm();
    });
  };

  return (
    <div className="space-y-6">
      <PageHero
        label="Available credit"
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

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>
              {editingId ? "Edit Credit Card" : "New Credit Card"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div>
                <FieldLabel>Bank / Card Logo</FieldLabel>
                <BankLogoPicker
                  value={logoKey}
                  kind="card"
                  bankHint={`${issuer} ${cardName}`}
                  onChange={(nextKey, bankLabel) => {
                    setLogoKey(nextKey);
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
                <FieldLabel>Last 4 Digits</FieldLabel>
                <Input
                  placeholder="1234"
                  maxLength={4}
                  minLength={4}
                  value={last4}
                  onChange={(e) => setLast4(e.target.value)}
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
                  placeholder="2"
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
              <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending
                    ? "Saving..."
                    : editingId
                      ? "Update Card"
                      : "Save Card"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {creditCards.length === 0 ? (
        <EmptyState
          icon={<CardIcon className="h-6 w-6" />}
          title="No credit cards added"
          description="Add your credit cards to track utilization gauges, statement cycles, and due date reminders."
          action={
            <Button size="sm" onClick={() => setShowForm(true)}>
              <Plus className="h-3.5 w-3.5" /> Add Credit Card
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {creditCards.map((card) => {
            const pct =
              card.credit_limit > 0
                ? Math.min(100, (card.used_amount / card.credit_limit) * 100)
                : 0;
            const rem = reminderById.get(card.id);

            return (
              <Card
                key={card.id}
                className="glass-wine flex flex-col justify-between"
              >
                <CardHeader className="flex flex-row items-start justify-between space-y-0">
                  <div className="flex items-center gap-2.5">
                    <BankLogo
                      logoKey={card.logo_key}
                      hint={`${card.issuer} ${card.card_name}`}
                      kind="card"
                      size="md"
                    />
                    <div>
                      <CardTitle>{card.card_name}</CardTitle>
                      <p className="text-xs text-muted-foreground">
                        {card.issuer} · ••{card.last4}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {card.status === "FROZEN" ? (
                      <Badge tone="neutral">Frozen</Badge>
                    ) : rem ? (
                      <Badge
                        tone={
                          rem.urgency === "CRITICAL" ||
                          rem.urgency === "OVERDUE"
                            ? "danger"
                            : rem.urgency === "SOON"
                              ? "warning"
                              : "info"
                        }
                      >
                        {rem.daysLeft === 0
                          ? "Due Today"
                          : `Due in ${rem.daysLeft}d`}
                      </Badge>
                    ) : (
                      <Badge tone="success">No Dues</Badge>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-muted-foreground">Used Amount</span>
                      <p className="text-base font-bold tabular-nums">
                        {formatCurrency(card.used_amount)}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Available</span>
                      <p className="text-base font-semibold tabular-nums text-emerald-500">
                        {formatCurrency(card.available_balance)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>Utilization: {pct.toFixed(1)}%</span>
                      <span>Limit: {formatCurrency(card.credit_limit)}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className={`h-full rounded-full ${
                          pct >= 70
                            ? "bg-rose-500"
                            : pct >= 30
                              ? "bg-amber-500"
                              : "bg-emerald-500"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                    <span>Bill Day: {card.statement_date}</span>
                    <span>Due Day: {card.due_date}</span>
                    <span>Reward: {card.reward_rate_pct}%</span>
                  </div>

                  {payingCardId === card.id ? (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Payment amount"
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                        />
                        <Button
                          size="sm"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              await recordCardBillPaymentAction(
                                card.id,
                                Number(payAmount) || card.used_amount,
                                paySourceAccountId
                              );
                              setPayingCardId(null);
                              setPayAmount("");
                            })
                          }
                        >
                          Pay
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setPayingCardId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                      <Select
                        value={paySourceAccountId}
                        onChange={(e) => setPaySourceAccountId(e.target.value)}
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
                          </option>
                        ))}
                      </Select>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        disabled={card.used_amount <= 0}
                        onClick={() => {
                          setPayingCardId(card.id);
                          setPayAmount(String(card.used_amount));
                          setPaySourceAccountId(debitAccounts[0]?.id || "");
                        }}
                      >
                        Record Bill Payment
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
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
                      >
                        <Snowflake className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={isPending}
                        onClick={() => startEdit(card)}
                        title="Edit card"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            await deleteRecordAction("Credit_Cards", card.id);
                          })
                        }
                        title="Delete card"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
