"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Landmark, Pencil, Plus, Trash2 } from "lucide-react";
import {
  addLoanEmiAction,
  deleteRecordAction,
  payLoanInstallmentAction,
  updateLoanEmiAction,
} from "@/app/actions/finance";
import { getPrimaryDebitAccount } from "@/lib/finance-logic";
import { formatCurrency, formatDate, todayISO } from "@/lib/utils";
import type { CreditCard, DebitAccount, LoanEmi } from "@/types/finance";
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

export function LoansView({
  loans,
  creditCards,
  debitAccounts,
}: {
  loans: LoanEmi[];
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [payingLoanId, setPayingLoanId] = useState<string | null>(null);
  const primaryDebitId = getPrimaryDebitAccount(debitAccounts)?.id || "";
  const [paySourceId, setPaySourceId] = useState(primaryDebitId);
  const [pendingDelete, setPendingDelete] = useState<LoanEmi | null>(null);
  const [isPending, startTransition] = useTransition();

  const [loanName, setLoanName] = useState("");
  const [lender, setLender] = useState("");
  const [loanType, setLoanType] = useState<LoanEmi["loan_type"]>("CC_EMI");
  const [linkedCardId, setLinkedCardId] = useState("");
  const [principal, setPrincipal] = useState("");
  const [rate, setRate] = useState("");
  const [tenure, setTenure] = useState("12");
  const [monthlyEmi, setMonthlyEmi] = useState("");
  const [isExistingLoan, setIsExistingLoan] = useState(false);
  const [alreadySpent, setAlreadySpent] = useState(false);
  const [paid, setPaid] = useState("0");
  const [nextDate, setNextDate] = useState(todayISO());
  const [formError, setFormError] = useState<string | null>(null);

  const common = useCommonActions();

  const tenureNum = Math.max(0, Math.trunc(Number(tenure) || 0));
  const rawPaidNum = Math.max(0, Math.trunc(Number(paid) || 0));
  const paidExceedsTenure = tenureNum > 0 && rawPaidNum > tenureNum;
  const effectivePaidNum =
    tenureNum > 0 ? Math.min(tenureNum, rawPaidNum) : rawPaidNum;
  const remainingPreview = Math.max(0, tenureNum - effectivePaidNum);
  const monthlyEmiNum = Math.max(0, Number(monthlyEmi) || 0);

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setLoanName("");
    setLender("");
    setLoanType("CC_EMI");
    setLinkedCardId("");
    setPrincipal("");
    setRate("");
    setTenure("12");
    setMonthlyEmi("");
    setIsExistingLoan(false);
    setAlreadySpent(false);
    setPaid("0");
    setNextDate(todayISO());
    setFormError(null);
  };

  const startEdit = (loan: LoanEmi) => {
    setEditingId(loan.id);
    setLoanName(loan.loan_name);
    setLender(loan.lender);
    setLoanType(loan.loan_type);
    setLinkedCardId(loan.linked_card_id);
    setPrincipal(String(loan.principal_amount));
    setRate(String(loan.interest_rate_pct));
    setTenure(String(loan.tenure_months));
    setMonthlyEmi(String(loan.monthly_emi));
    setIsExistingLoan(
      loan.paid_installments > 0 || Boolean(loan.already_spent)
    );
    setAlreadySpent(Boolean(loan.already_spent));
    setPaid(String(loan.paid_installments));
    setNextDate(loan.next_emi_date || todayISO());
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (paidExceedsTenure) {
      setFormError(
        `Already paid EMIs (${rawPaidNum}) cannot exceed total tenure (${tenureNum} months).`
      );
      return;
    }
    if (isPending) return;
    if (isOfflineNow()) {
      setFormError(
        "You appear to be offline. Reconnect to the internet and try again."
      );
      return;
    }
    setFormError(null);
    const payload = {
      loan_name: loanName,
      lender,
      loan_type: loanType,
      linked_card_id: linkedCardId,
      principal_amount: Number(principal) || 0,
      interest_rate_pct: Number(rate) || 0,
      tenure_months: Number(tenure),
      monthly_emi: Number(monthlyEmi),
      paid_installments: isExistingLoan || editingId ? rawPaidNum : 0,
      next_emi_date: nextDate,
      already_spent: alreadySpent,
    };

    startTransition(async () => {
      try {
        if (editingId) {
          await updateLoanEmiAction(editingId, payload);
        } else {
          await addLoanEmiAction(payload);
        }
        resetForm();
      } catch (err) {
        setFormError(getActionErrorMessage(err, "Failed to save loan."));
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHero
        label="Monthly EMI"
        value={loans
          .filter((l) => l.status === "ACTIVE")
          .reduce((s, l) => s + l.monthly_emi, 0)}
        stats={[
          {
            label: "Left to pay",
            value: loans
              .filter((l) => l.status === "ACTIVE")
              .reduce(
                (s, l) => s + l.monthly_emi * l.remaining_installments,
                0
              ),
            tone: "negative",
          },
          {
            label: "Principal",
            value: loans
              .filter((l) => l.status === "ACTIVE" && !l.already_spent)
              .reduce((s, l) => s + l.principal_amount, 0),
          },
        ]}
        actions={[
          {
            label: "Add loan",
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
              {editingId ? "Edit Loan / EMI" : "New Loan or EMI"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div>
                <FieldLabel>Loan / EMI Name</FieldLabel>
                <Input
                  placeholder="e.g. MacBook EMI"
                  value={loanName}
                  onChange={(e) => setLoanName(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>Lender / Bank</FieldLabel>
                <Input
                  placeholder="e.g. HDFC Bank"
                  value={lender}
                  onChange={(e) => setLender(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>Loan Type</FieldLabel>
                <Select
                  value={loanType}
                  onChange={(e) =>
                    setLoanType(e.target.value as LoanEmi["loan_type"])
                  }
                >
                  <option value="CC_EMI">Credit Card EMI</option>
                  <option value="PERSONAL_LOAN">Personal Loan</option>
                  <option value="HOME_LOAN">Home Loan</option>
                  <option value="AUTO_LOAN">Auto Loan</option>
                </Select>
              </div>
              <div>
                <FieldLabel>Linked Credit Card</FieldLabel>
                <Select
                  value={linkedCardId}
                  onChange={(e) => setLinkedCardId(e.target.value)}
                >
                  <option value="">No Linked Card</option>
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
                <FieldLabel>
                  {alreadySpent
                    ? "Original Principal (Optional)"
                    : "Principal Amount"}
                </FieldLabel>
                <Input
                  type="number"
                  min={0}
                  placeholder={
                    alreadySpent ? "Optional for spent loans" : "120000"
                  }
                  value={principal}
                  onChange={(e) => setPrincipal(e.target.value)}
                  required={!alreadySpent}
                />
              </div>
              <div>
                <FieldLabel>Interest Rate (% p.a.)</FieldLabel>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="12.5"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>Total Tenure (Months)</FieldLabel>
                <Input
                  type="number"
                  min={1}
                  placeholder="12"
                  value={tenure}
                  onChange={(e) => setTenure(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>Monthly EMI</FieldLabel>
                <Input
                  type="number"
                  placeholder="10660"
                  value={monthlyEmi}
                  onChange={(e) => setMonthlyEmi(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>Next EMI Date</FieldLabel>
                <DatePicker value={nextDate} onChange={setNextDate} required />
              </div>

              <div className="sm:col-span-2 lg:col-span-4 rounded-2xl border border-border/70 bg-background/40 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      Installment Progress
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Already started this loan or EMI? Track how many
                      installments you already paid.
                    </p>
                  </div>
                  <div className="inline-flex rounded-full border border-border bg-secondary/60 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setIsExistingLoan(false);
                        setAlreadySpent(false);
                        setPaid("0");
                        setFormError(null);
                      }}
                      className={`rounded-full px-3 py-1 font-medium transition-colors ${
                        !isExistingLoan
                          ? "btn-red"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Fresh (0 paid)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsExistingLoan(true);
                        setAlreadySpent(true);
                        if (paid === "0") setPaid("");
                        setFormError(null);
                      }}
                      className={`rounded-full px-3 py-1 font-medium transition-colors ${
                        isExistingLoan
                          ? "btn-red"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Old / Ongoing Loan
                    </button>
                  </div>
                </div>

                <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-border/60 bg-background/50 px-3 py-2.5 text-xs">
                  <input
                    type="checkbox"
                    checked={alreadySpent}
                    onChange={(e) => setAlreadySpent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-brand-500"
                  />
                  <span className="leading-relaxed text-muted-foreground">
                    <strong className="font-semibold text-foreground">
                      Loan amount already spent — track EMIs only
                    </strong>
                    <span className="block text-[11px]">
                      Loans never add to your bank or Home Total balance.
                      Enabling this also excludes the loan amount from the
                      Principal total and makes Principal optional.
                    </span>
                  </span>
                </label>

                {(isExistingLoan || editingId) && (
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                    <div>
                      <FieldLabel>
                        Already Paid EMIs (out of {tenureNum || 0})
                      </FieldLabel>
                      <Input
                        type="number"
                        min={0}
                        max={tenureNum > 0 ? tenureNum : undefined}
                        placeholder="e.g. 4"
                        value={paid}
                        onChange={(e) => {
                          setPaid(e.target.value);
                          setFormError(null);
                        }}
                      />
                    </div>
                    <div
                      className={`rounded-xl border px-3 py-2 text-xs ${
                        paidExceedsTenure
                          ? "border-rose-500/40 bg-rose-500/10 text-rose-500 dark:text-rose-400"
                          : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {paidExceedsTenure ? (
                        <span>
                          Paid EMIs ({rawPaidNum}) cannot be more than total
                          tenure ({tenureNum}).
                        </span>
                      ) : (
                        <span>
                          <strong>
                            {effectivePaidNum} / {tenureNum}
                          </strong>{" "}
                          paid ·{" "}
                          <strong>{remainingPreview} remaining EMIs</strong>
                          {monthlyEmiNum > 0 &&
                            ` (${formatCurrency(remainingPreview * monthlyEmiNum)} left)`}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <SaveStatusNotice
                className="sm:col-span-2 lg:col-span-4"
                isPending={isPending}
                label={editingId ? "Updating loan..." : "Saving loan..."}
                error={formError}
              />

              <div className="sm:col-span-2 lg:col-span-4 flex items-end justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={resetForm}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  loading={isPending}
                  disabled={paidExceedsTenure}
                >
                  {isPending
                    ? "Saving..."
                    : editingId
                      ? "Update Loan"
                      : "Save Loan"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {loans.length === 0 ? (
        <EmptyState
          icon={<Landmark className="h-6 w-6" />}
          title="No active loans or EMIs"
          description="Track personal loans, home loans, or credit card EMIs and log monthly installments."
          action={
            <Button size="sm" onClick={() => setShowForm(true)}>
              <Plus className="h-3.5 w-3.5" /> Add Loan / EMI
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {loans.map((loan) => {
            const linkedCard = creditCards.find(
              (c) => c.id === loan.linked_card_id
            );
            const pct =
              loan.tenure_months > 0
                ? (loan.paid_installments / loan.tenure_months) * 100
                : 0;
            return (
              <Card key={loan.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <BankLogo
                      logoKey={linkedCard?.logo_key}
                      hint={
                        linkedCard
                          ? `${linkedCard.issuer} ${linkedCard.card_name}`
                          : loan.lender
                      }
                      kind={linkedCard ? "card" : "bank"}
                      size="md"
                    />
                    <div className="min-w-0">
                      <CardTitle className="truncate">
                        {loan.loan_name}
                      </CardTitle>
                      <p className="truncate text-xs text-muted-foreground">
                        {loan.lender} · {loan.interest_rate_pct}% p.a.
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    {loan.already_spent && (
                      <Badge tone="neutral">EMI only · Spent</Badge>
                    )}
                    <Badge
                      tone={loan.status === "CLOSED" ? "success" : "warning"}
                    >
                      {loan.status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                    <div>
                      <span className="text-muted-foreground">Monthly EMI</span>
                      <p className="text-base font-bold tabular-nums">
                        {formatCurrency(loan.monthly_emi)}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Principal</span>
                      <p className="font-semibold tabular-nums">
                        {loan.already_spent && loan.principal_amount === 0
                          ? "Already spent"
                          : formatCurrency(loan.principal_amount)}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Left to Pay</span>
                      <p className="font-semibold tabular-nums">
                        {formatCurrency(
                          loan.monthly_emi * loan.remaining_installments
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Next EMI</span>
                      <p className="font-semibold">
                        {formatDate(loan.next_emi_date)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>
                        Paid: {loan.paid_installments} / {loan.tenure_months}{" "}
                        months
                      </span>
                      <span>{loan.remaining_installments} remaining</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>

                  {loan.status === "ACTIVE" &&
                    (payingLoanId === loan.id ? (
                      <div className="space-y-2">
                        <Select
                          value={paySourceId}
                          onChange={(e) => setPaySourceId(e.target.value)}
                        >
                          <option value="">
                            Update installment only (no account debit)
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
                          {creditCards.map((c) => (
                            <option
                              key={c.id}
                              value={c.id}
                              data-bank-logo={c.logo_key || ""}
                              data-bank-hint={`${c.issuer} ${c.card_name}`}
                              data-bank-kind="card"
                            >
                              Charge {c.card_name}
                              {c.last4 ? ` (••${c.last4})` : ""}
                            </option>
                          ))}
                        </Select>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            className="flex-1"
                            disabled={isPending}
                            onClick={() =>
                              startTransition(async () => {
                                await payLoanInstallmentAction(
                                  loan.id,
                                  paySourceId
                                );
                                setPayingLoanId(null);
                              })
                            }
                          >
                            Confirm EMI Paid
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setPayingLoanId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          disabled={isPending}
                          onClick={() => {
                            setPayingLoanId(loan.id);
                            setPaySourceId(
                              loan.linked_card_id || primaryDebitId
                            );
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          Mark Current EMI Paid
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={isPending}
                          onClick={() => startEdit(loan)}
                          title="Edit loan"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={isPending}
                          onClick={() => setPendingDelete(loan)}
                          title="Delete loan"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    ))}

                  {loan.status === "CLOSED" && (
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isPending}
                        onClick={() => startEdit(loan)}
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isPending}
                        onClick={() => setPendingDelete(loan)}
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

      {pendingDelete && (
        <ConfirmDialog
          open
          title={`Delete "${pendingDelete.loan_name}"?`}
          description="This loan or EMI schedule will be permanently deleted."
          isPending={isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const target = pendingDelete;
            startTransition(async () => {
              await deleteRecordAction("Loans_EMIs", target.id);
              setPendingDelete(null);
            });
          }}
        />
      )}
    </div>
  );
}
