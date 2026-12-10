"use client";

import { useState, useTransition } from "react";
import { Handshake, Pencil, Plus, Trash2 } from "lucide-react";
import {
  addDebtAction,
  deleteRecordAction,
  settleDebtAction,
  updateDebtAction,
} from "@/app/actions/finance";
import { getPrimaryDebitAccount } from "@/lib/finance-logic";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import type { DebitAccount, DebtRecord } from "@/types/finance";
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
import { useTimeFormat } from "./ui/time-format-store";
import { ConfirmDialog } from "./ui/confirm-dialog";
import {
  getActionErrorMessage,
  isOfflineNow,
  SaveStatusNotice,
} from "./ui/save-status";

export function DebtsView({
  debts,
  debitAccounts,
}: {
  debts: DebtRecord[];
  debitAccounts: DebitAccount[];
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [settleAmt, setSettleAmt] = useState("");
  const primaryDebitId = getPrimaryDebitAccount(debitAccounts)?.id || "";
  const [settleAccountId, setSettleAccountId] = useState(primaryDebitId);
  const [pendingDelete, setPendingDelete] = useState<DebtRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [timeFormat] = useTimeFormat();
  const [debtSection, setDebtSection] = useState<"ACTIVE" | "HISTORY">(
    "ACTIVE"
  );

  const [person, setPerson] = useState("");
  const [direction, setDirection] = useState<"LENT" | "BORROWED">("LENT");
  const [totalAmount, setTotalAmount] = useState("");
  const [settledAmount, setSettledAmount] = useState("0");
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");

  const totalLent = debts
    .filter((d) => d.direction === "LENT" && d.status !== "SETTLED")
    .reduce((s, d) => s + d.remaining_amount, 0);
  const totalBorrowed = debts
    .filter((d) => d.direction === "BORROWED" && d.status !== "SETTLED")
    .reduce((s, d) => s + d.remaining_amount, 0);
  const activeDebts = debts.filter((debt) => debt.status !== "SETTLED");
  const settledDebts = debts.filter((debt) => debt.status === "SETTLED");
  const visibleDebts = debtSection === "ACTIVE" ? activeDebts : settledDebts;

  const common = useCommonActions();

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setPerson("");
    setDirection("LENT");
    setTotalAmount("");
    setSettledAmount("0");
    setDueDate("");
    setNotes("");
    setFormError(null);
  };

  const startEdit = (debt: DebtRecord) => {
    setEditingId(debt.id);
    setPerson(debt.person_name);
    setDirection(debt.direction);
    setTotalAmount(String(debt.total_amount));
    setSettledAmount(String(debt.settled_amount));
    setDueDate(debt.due_date);
    setNotes(debt.notes);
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
      person_name: person,
      direction,
      total_amount: Number(totalAmount),
      settled_amount: Number(settledAmount) || 0,
      due_date: dueDate,
      notes,
    };

    startTransition(async () => {
      try {
        if (editingId) {
          await updateDebtAction(editingId, payload);
        } else {
          await addDebtAction(payload);
        }
        resetForm();
      } catch (err) {
        setFormError(getActionErrorMessage(err, "Failed to save debt record."));
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHero
        label="Net Position"
        value={totalLent - totalBorrowed}
        stats={[
          { label: "Owed to you", value: totalLent, tone: "positive" },
          { label: "You owe", value: totalBorrowed, tone: "negative" },
        ]}
        actions={[
          {
            label: "Add debt",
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
              {editingId ? "Edit Debt / IOU" : "New Debt / IOU"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div>
                <FieldLabel>Person Name</FieldLabel>
                <Input
                  placeholder="Enter person or contact name"
                  value={person}
                  onChange={(e) => setPerson(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>Direction</FieldLabel>
                <Select
                  value={direction}
                  onChange={(e) =>
                    setDirection(e.target.value as "LENT" | "BORROWED")
                  }
                >
                  <option value="LENT">Lent (Owed to me)</option>
                  <option value="BORROWED">Borrowed (I owe)</option>
                </Select>
              </div>
              <div>
                <FieldLabel>Total Amount</FieldLabel>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>Due Date (Optional)</FieldLabel>
                <DatePicker
                  value={dueDate}
                  onChange={setDueDate}
                  placeholder="No Due Date"
                  allowClear
                />
              </div>
              <div>
                <FieldLabel>Notes</FieldLabel>
                <Input
                  placeholder="Optional memo"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
              <SaveStatusNotice
                className="sm:col-span-2 lg:col-span-5"
                isPending={isPending}
                label={
                  editingId
                    ? "Updating debt record..."
                    : "Saving debt record..."
                }
                error={formError}
              />
              <div className="sm:col-span-2 lg:col-span-5 flex justify-end gap-2">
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
                      ? "Update Record"
                      : "Save Record"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div
        className="glass inline-flex items-center gap-1 rounded-full p-1"
        role="tablist"
        aria-label="Personal debt records"
      >
        {(
          [
            ["ACTIVE", `Active (${activeDebts.length})`],
            ["HISTORY", `History (${settledDebts.length})`],
          ] as const
        ).map(([section, label]) => (
          <button
            key={section}
            type="button"
            role="tab"
            aria-selected={debtSection === section}
            onClick={() => setDebtSection(section)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
              debtSection === section
                ? "btn-red"
                : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {visibleDebts.length === 0 ? (
        <EmptyState
          icon={<Handshake className="h-6 w-6" />}
          title={
            debtSection === "HISTORY"
              ? "No Settled Debts Yet"
              : "No Active Personal Debts"
          }
          description={
            debtSection === "HISTORY"
              ? "Fully settled debt records will appear here."
              : "Keep track of money you lent to friends or borrowed, with partial or full settlement logging."
          }
          action={
            debtSection === "ACTIVE" ? (
              <Button size="sm" onClick={() => setShowForm(true)}>
                <Plus className="h-3.5 w-3.5" /> Add Debt Record
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div
          className={
            debtSection === "HISTORY"
              ? "divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/70 bg-card/60"
              : "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          }
        >
          {visibleDebts.map((debt) =>
            debtSection === "HISTORY" ? (
              <div
                key={debt.id}
                className="flex min-h-[62px] items-center gap-3 px-3 py-2.5 sm:px-4"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-foreground/[0.06] text-muted-foreground">
                  <Handshake className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {debt.person_name}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {debt.direction === "LENT"
                      ? "Lent · Owed to you"
                      : "Borrowed · You owed"}
                    {debt.notes ? ` · ${debt.notes}` : ""}
                  </p>
                  <p className="truncate text-[10px] text-muted-foreground/80">
                    Settled {formatDateTime(debt.settled_at || "", timeFormat)}
                  </p>
                </div>
                <span className="hidden shrink-0 text-xs tabular-nums text-muted-foreground sm:block">
                  {formatCurrency(debt.total_amount)} settled
                </span>
                <Badge tone="success">Settled</Badge>
                <div className="flex shrink-0 items-center">
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={isPending}
                    onClick={() => startEdit(debt)}
                    title="Edit debt"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={isPending}
                    onClick={() => setPendingDelete(debt)}
                    title="Delete debt"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              </div>
            ) : (
              <Card key={debt.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground/[0.07] text-brand-400">
                      <Handshake className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <CardTitle className="truncate">
                        {debt.person_name}
                      </CardTitle>
                      <p className="truncate text-xs text-muted-foreground">
                        {debt.direction === "LENT" ? "Owes you" : "You owe"}
                      </p>
                    </div>
                  </div>
                  <Badge
                    className="shrink-0"
                    tone={
                      debt.status === "SETTLED"
                        ? "success"
                        : debt.status === "PARTIAL"
                          ? "warning"
                          : "danger"
                    }
                  >
                    {debt.status}
                  </Badge>
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-2xl font-bold tabular-nums">
                      {formatCurrency(debt.remaining_amount)}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      of {formatCurrency(debt.total_amount)}
                    </span>
                  </div>
                  {(debt.due_date || debt.notes) && (
                    <div className="text-xs text-muted-foreground">
                      {debt.due_date ? `Due: ${formatDate(debt.due_date)}` : ""}
                      {debt.due_date && debt.notes ? " · " : ""}
                      {debt.notes}
                    </div>
                  )}

                  {debt.status !== "SETTLED" && settlingId === debt.id ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Settlement amount"
                          value={settleAmt}
                          onChange={(e) => setSettleAmt(e.target.value)}
                          className="min-w-[130px] flex-1"
                        />
                        <Button
                          size="sm"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              await settleDebtAction(
                                debt.id,
                                Number(settleAmt) || debt.remaining_amount,
                                settleAccountId
                              );
                              setSettlingId(null);
                              setSettleAmt("");
                            })
                          }
                        >
                          Settle
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setSettlingId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                      <Select
                        value={settleAccountId}
                        onChange={(e) => setSettleAccountId(e.target.value)}
                      >
                        <option value="">
                          Update Debt Record Only (No Account Change)
                        </option>
                        <option value="CASH">Cash In Hand</option>
                        {debitAccounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {debt.direction === "LENT" ? "Credit" : "Debit"}{" "}
                            {a.account_name} (••{a.last4})
                          </option>
                        ))}
                      </Select>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      {debt.status !== "SETTLED" && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          onClick={() => {
                            setSettlingId(debt.id);
                            setSettleAmt(String(debt.remaining_amount));
                            setSettleAccountId(primaryDebitId);
                          }}
                        >
                          Record Settlement
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={isPending}
                        onClick={() => startEdit(debt)}
                        title="Edit debt"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={isPending}
                        onClick={() => setPendingDelete(debt)}
                        title="Delete debt"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          )}
        </div>
      )}

      {pendingDelete && (
        <ConfirmDialog
          open
          title={`Delete debt with "${pendingDelete.person_name}"?`}
          description="This debt record will be permanently deleted."
          isPending={isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const target = pendingDelete;
            startTransition(async () => {
              await deleteRecordAction("Debts", target.id);
              setPendingDelete(null);
            });
          }}
        />
      )}
    </div>
  );
}
