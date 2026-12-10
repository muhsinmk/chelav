"use client";

import { useState, useTransition } from "react";
import {
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Trash2,
} from "lucide-react";
import {
  addSubscriptionAction,
  deleteRecordAction,
  renewSubscriptionAction,
  updateSubscriptionAction,
} from "@/app/actions/finance";
import { diffDaysFromToday } from "@/lib/finance-logic";
import {
  getPrimaryCreditCard,
  getPrimaryDebitAccount,
} from "@/lib/finance-logic";
import { formatCurrency, formatDate, todayISO } from "@/lib/utils";
import type {
  CreditCard,
  DebitAccount,
  PaymentMode,
  Subscription,
} from "@/types/finance";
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
import { useShell } from "./shell-context";
import {
  getActionErrorMessage,
  isOfflineNow,
  SaveStatusNotice,
} from "./ui/save-status";

export function SubscriptionsView({
  subscriptions,
  creditCards,
  debitAccounts,
}: {
  subscriptions: Subscription[];
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
}) {
  const { categories: shellCategories } = useShell();
  const subscriptionCategories = shellCategories
    .filter((c) => c.type === "EXPENSE")
    .map((c) => c.name);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Subscription | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [serviceName, setServiceName] = useState("");
  const [category, setCategory] = useState("Software / Cloud");
  const [amount, setAmount] = useState("");
  const [cycle, setCycle] = useState<Subscription["billing_cycle"]>("MONTHLY");
  const primaryCardId = getPrimaryCreditCard(creditCards)?.id || "";
  const primaryDebitId = getPrimaryDebitAccount(debitAccounts)?.id || "";
  const defaultSubMode: PaymentMode =
    creditCards.length > 0
      ? "CREDIT_CARD"
      : debitAccounts.length > 0
        ? "UPI"
        : "CREDIT_CARD";
  const defaultSubAccountId =
    defaultSubMode === "CREDIT_CARD" ? primaryCardId : primaryDebitId;

  const [mode, setMode] = useState<PaymentMode>(defaultSubMode);
  const [accountId, setAccountId] = useState(defaultSubAccountId);
  const [renewalDate, setRenewalDate] = useState(todayISO());
  const [autoDebit, setAutoDebit] = useState(true);
  const [status, setStatus] = useState<Subscription["status"]>("ACTIVE");

  const monthlyRunRate = subscriptions
    .filter((s) => s.status === "ACTIVE")
    .reduce((sum, s) => {
      if (s.billing_cycle === "YEARLY") return sum + s.amount / 12;
      if (s.billing_cycle === "QUARTERLY") return sum + s.amount / 3;
      return sum + s.amount;
    }, 0);

  const common = useCommonActions();

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setServiceName("");
    setCategory("Software / Cloud");
    setAmount("");
    setCycle("MONTHLY");
    setMode(defaultSubMode);
    setAccountId(defaultSubAccountId);
    setRenewalDate(todayISO());
    setAutoDebit(true);
    setStatus("ACTIVE");
    setFormError(null);
  };

  const startEdit = (sub: Subscription) => {
    setEditingId(sub.id);
    setServiceName(sub.service_name);
    setCategory(sub.category);
    setAmount(String(sub.amount));
    setCycle(sub.billing_cycle);
    setMode(sub.payment_mode);
    setAccountId(sub.account_id);
    setRenewalDate(sub.next_renewal_date || todayISO());
    setAutoDebit(sub.auto_debit);
    setStatus(sub.status);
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
      service_name: serviceName,
      category,
      amount: Number(amount),
      billing_cycle: cycle,
      payment_mode: mode,
      account_id: accountId,
      next_renewal_date: renewalDate,
      auto_debit: autoDebit,
      status,
    };

    startTransition(async () => {
      try {
        if (editingId) {
          await updateSubscriptionAction(editingId, payload);
        } else {
          await addSubscriptionAction(payload);
        }
        resetForm();
      } catch (err) {
        setFormError(
          getActionErrorMessage(err, "Failed to save subscription.")
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHero
        label="Monthly run-rate"
        value={monthlyRunRate}
        note={`${subscriptions.filter((s) => s.status === "ACTIVE").length} active subscription(s)`}
        actions={[
          {
            label: "Add new",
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
              {editingId ? "Edit Subscription" : "New Subscription"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div>
                <FieldLabel>Service Name</FieldLabel>
                <Input
                  placeholder="e.g. Spotify, iCloud+"
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>Category</FieldLabel>
                <Input
                  list="subscription-category-options"
                  placeholder="Software / Cloud"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  required
                />
                <datalist id="subscription-category-options">
                  {subscriptionCategories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <FieldLabel>Amount</FieldLabel>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>Billing Cycle</FieldLabel>
                <Select
                  value={cycle}
                  onChange={(e) =>
                    setCycle(e.target.value as Subscription["billing_cycle"])
                  }
                >
                  <option value="MONTHLY">Monthly</option>
                  <option value="QUARTERLY">Quarterly</option>
                  <option value="YEARLY">Yearly</option>
                </Select>
              </div>
              <div>
                <FieldLabel>Payment Mode</FieldLabel>
                <Select
                  value={mode}
                  onChange={(e) => {
                    const nextMode = e.target.value as PaymentMode;
                    setMode(nextMode);
                    if (!editingId) {
                      setAccountId(
                        nextMode === "CREDIT_CARD"
                          ? primaryCardId
                          : primaryDebitId
                      );
                    }
                  }}
                >
                  <option value="CREDIT_CARD" data-payment-mode="CREDIT_CARD">
                    Credit Card
                  </option>
                  <option value="DEBIT_CARD" data-payment-mode="DEBIT_CARD">
                    Debit Card
                  </option>
                  <option value="UPI" data-payment-mode="UPI">
                    UPI AutoPay
                  </option>
                </Select>
              </div>
              <div>
                <FieldLabel>Linked Card / Account</FieldLabel>
                <Select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  <option value="">Select Card / Account</option>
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
                <FieldLabel>Next Renewal Date</FieldLabel>
                <DatePicker
                  value={renewalDate}
                  onChange={setRenewalDate}
                  required
                />
              </div>
              {editingId && (
                <div>
                  <FieldLabel>Status</FieldLabel>
                  <Select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as Subscription["status"])
                    }
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="PAUSED">Paused</option>
                    <option value="CANCELLED">Cancelled</option>
                  </Select>
                </div>
              )}
              <SaveStatusNotice
                className="sm:col-span-2 lg:col-span-4"
                isPending={isPending}
                label={
                  editingId
                    ? "Updating subscription..."
                    : "Saving subscription..."
                }
                error={formError}
              />
              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={autoDebit}
                    onChange={(e) => setAutoDebit(e.target.checked)}
                    className="rounded border-input"
                  />
                  Auto-Debit Enabled
                </label>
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
                    {isPending ? "Saving..." : editingId ? "Update" : "Save"}
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {subscriptions.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-6 w-6" />}
          title="No recurring subscriptions yet"
          description="Monitor monthly, quarterly, or yearly renewals and automatically log charges when they renew."
          action={
            <Button size="sm" onClick={() => setShowForm(true)}>
              <Plus className="h-3.5 w-3.5" /> Add Subscription
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {subscriptions.map((sub) => {
            const daysLeft = sub.next_renewal_date
              ? diffDaysFromToday(new Date(sub.next_renewal_date))
              : 999;
            const linkedCard = creditCards.find((c) => c.id === sub.account_id);
            const linkedAcc = debitAccounts.find(
              (a) => a.id === sub.account_id
            );
            return (
              <Card key={sub.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {linkedCard || linkedAcc ? (
                      <BankLogo
                        logoKey={linkedCard?.logo_key ?? linkedAcc?.logo_key}
                        hint={
                          linkedCard
                            ? `${linkedCard.issuer} ${linkedCard.card_name}`
                            : `${linkedAcc!.bank_name} ${linkedAcc!.account_name}`
                        }
                        kind={linkedCard ? "card" : "bank"}
                        size="md"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground/[0.07] text-brand-400">
                        <Repeat className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <CardTitle className="truncate">
                        {sub.service_name}
                      </CardTitle>
                      <p className="truncate text-xs text-muted-foreground">
                        {sub.category} · {sub.billing_cycle}
                        {linkedCard
                          ? ` · ${linkedCard.card_name}${linkedCard.last4 ? ` (••${linkedCard.last4})` : ""}`
                          : linkedAcc
                            ? ` · ${linkedAcc.account_name} (••${linkedAcc.last4})`
                            : ""}
                      </p>
                    </div>
                  </div>
                  {sub.status === "ACTIVE" && daysLeft >= 0 && daysLeft <= 7 ? (
                    <Badge className="shrink-0" tone="warning">
                      Renews in {daysLeft}d
                    </Badge>
                  ) : (
                    <Badge
                      className="shrink-0"
                      tone={
                        sub.status === "ACTIVE"
                          ? "success"
                          : sub.status === "PAUSED"
                            ? "warning"
                            : "neutral"
                      }
                    >
                      {sub.status}
                    </Badge>
                  )}
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <p className="text-2xl font-bold tabular-nums">
                      {formatCurrency(sub.amount)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Next Renewal: {formatDate(sub.next_renewal_date)} ·{" "}
                      {sub.auto_debit ? "Auto-Debit On" : "Manual"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5">
                    {sub.status === "ACTIVE" && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            await renewSubscriptionAction(sub.id);
                          })
                        }
                        title="Log renewal transaction and advance next renewal date"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Log Renewal
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isPending}
                      onClick={() =>
                        startTransition(async () => {
                          await updateSubscriptionAction(sub.id, {
                            ...sub,
                            status:
                              sub.status === "ACTIVE" ? "PAUSED" : "ACTIVE",
                          });
                        })
                      }
                      title={
                        sub.status === "ACTIVE"
                          ? "Pause subscription"
                          : "Resume subscription"
                      }
                    >
                      {sub.status === "ACTIVE" ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isPending}
                      onClick={() => startEdit(sub)}
                      title="Edit subscription"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isPending}
                      onClick={() => setPendingDelete(sub)}
                      title="Delete subscription"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {pendingDelete && (
        <ConfirmDialog
          open
          title={`Delete "${pendingDelete.service_name}"?`}
          description="This recurring subscription will be permanently deleted."
          isPending={isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const target = pendingDelete;
            startTransition(async () => {
              await deleteRecordAction("Subscriptions", target.id);
              setPendingDelete(null);
            });
          }}
        />
      )}
    </div>
  );
}
