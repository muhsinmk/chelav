"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Landmark,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import {
  addLoanEmiAction,
  deleteRecordAction,
  payLoanInstallmentAction,
  updateLoanEmiAction,
} from "@/app/actions/finance";
import { recordGoldLoanPaymentAction } from "@/app/actions/loans";
import {
  advanceMonthlyDateWithDay,
  calculateLoanInterestRatePct,
  estimateLoanEndDate,
  formatOrdinalDay,
  getCurrentLoanEmiAmount,
  getEffectiveEmiDay,
  getLoanRemainingTotal,
  getNextEmiDateForDay,
  getPrimaryDebitAccount,
  validateLoanScheduleDates,
} from "@/lib/finance-logic";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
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
import { useTimeFormat } from "./ui/time-format-store";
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
  const [payCount, setPayCount] = useState("1");
  const [payAmount, setPayAmount] = useState("");
  const [updateMonthlyEmi, setUpdateMonthlyEmi] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<LoanEmi | null>(null);
  const [loanSection, setLoanSection] = useState<"ACTIVE" | "HISTORY">(
    "ACTIVE"
  );
  const [goldPaymentLoanId, setGoldPaymentLoanId] = useState<string | null>(
    null
  );
  const [goldPaymentAmount, setGoldPaymentAmount] = useState("");
  const [goldPaymentSourceId, setGoldPaymentSourceId] =
    useState(primaryDebitId);
  const [goldPaymentError, setGoldPaymentError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const loanTypeLabel: Record<LoanEmi["loan_type"], string> = {
    CC_EMI: "Credit Card EMI",
    PERSONAL_LOAN: "Personal Loan",
    HOME_LOAN: "Home Loan",
    AUTO_LOAN: "Auto Loan",
    GOLD_LOAN: "Gold Loan",
  };

  const [loanName, setLoanName] = useState("");
  const [lender, setLender] = useState("");
  const [loanType, setLoanType] = useState<LoanEmi["loan_type"]>("CC_EMI");
  const [linkedCardId, setLinkedCardId] = useState("");
  const [principal, setPrincipal] = useState("");
  const [rate, setRate] = useState("");
  const [tenure, setTenure] = useState("12");
  const [monthlyEmi, setMonthlyEmi] = useState("");
  const [lastEmi, setLastEmi] = useState("");
  const [isExistingLoan, setIsExistingLoan] = useState(false);
  const [alreadySpent, setAlreadySpent] = useState(false);
  const [paid, setPaid] = useState("0");
  const [loanStartDate, setLoanStartDate] = useState("");
  const [emiDay, setEmiDay] = useState("");
  const [nextDate, setNextDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [timeFormat] = useTimeFormat();
  const activeLoans = loans.filter((loan) => loan.status === "ACTIVE");
  const closedLoans = loans.filter((loan) => loan.status === "CLOSED");
  const visibleLoans = loanSection === "ACTIVE" ? activeLoans : closedLoans;

  const common = useCommonActions();

  const tenureNum = Math.max(0, Math.trunc(Number(tenure) || 0));
  const rawPaidNum = Math.max(0, Math.trunc(Number(paid) || 0));
  const paidExceedsTenure = tenureNum > 0 && rawPaidNum > tenureNum;
  const effectivePaidNum =
    tenureNum > 0 ? Math.min(tenureNum, rawPaidNum) : rawPaidNum;
  const remainingPreview = Math.max(0, tenureNum - effectivePaidNum);
  const monthlyEmiNum = Math.max(0, Number(monthlyEmi) || 0);
  const lastEmiNum = Math.max(0, Number(lastEmi) || 0);
  const principalNum = Math.max(0, Number(principal) || 0);
  const effectiveDayNum = Math.min(
    31,
    Math.max(0, Math.trunc(Number(emiDay) || 0))
  );
  const estimatedRatePct = calculateLoanInterestRatePct({
    principal: principalNum,
    tenureMonths: tenureNum,
    monthlyEmi: monthlyEmiNum,
    lastEmi: lastEmiNum > 0 ? lastEmiNum : undefined,
  });
  const totalInterestPreview =
    principalNum > 0 && tenureNum > 0 && monthlyEmiNum > 0
      ? Math.max(
          0,
          (tenureNum - 1) * monthlyEmiNum +
            (lastEmiNum > 0 ? lastEmiNum : monthlyEmiNum) -
            principalNum
        )
      : 0;
  const remainingTotalPreview = getLoanRemainingTotal({
    monthly_emi: monthlyEmiNum,
    last_emi_amount: lastEmiNum > 0 ? lastEmiNum : undefined,
    remaining_installments: remainingPreview,
    status: "ACTIVE",
  });
  const estimatedEndDate = estimateLoanEndDate(
    nextDate,
    remainingPreview,
    effectiveDayNum || undefined
  );
  const scheduleCheck = validateLoanScheduleDates({
    nextEmiDate: nextDate,
    endDate,
    tenureMonths: tenureNum,
    paidInstallments: effectivePaidNum,
    emiDay: effectiveDayNum || undefined,
  });
  const dateRangeCheck =
    loanType === "GOLD_LOAN"
      ? { ...scheduleCheck, valid: true }
      : scheduleCheck;

  const syncFromFirstEmiDate = (
    firstDateVal: string,
    paidCount: number,
    totalMonths: number,
    explicitDay: number
  ) => {
    setLoanStartDate(firstDateVal);
    if (!firstDateVal) return;
    const match = /^\d{4}-\d{2}-(\d{2})$/.exec(firstDateVal);
    const derivedDay =
      explicitDay >= 1 && explicitDay <= 31
        ? explicitDay
        : match
          ? Number(match[1])
          : 0;
    if (derivedDay >= 1 && derivedDay <= 31 && !explicitDay) {
      setEmiDay(String(derivedDay));
    }
    const safePaid = Math.min(totalMonths || paidCount, Math.max(0, paidCount));
    const computedNext =
      safePaid >= totalMonths && totalMonths > 0
        ? ""
        : advanceMonthlyDateWithDay(
            firstDateVal,
            derivedDay || undefined,
            safePaid
          );
    setNextDate(computedNext);
    if (totalMonths > 0) {
      setEndDate(
        estimateLoanEndDate(firstDateVal, totalMonths, derivedDay || undefined)
      );
    }
    setFormError(null);
  };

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
    setLastEmi("");
    setIsExistingLoan(false);
    setAlreadySpent(false);
    setPaid("0");
    setLoanStartDate("");
    setEmiDay("");
    setNextDate("");
    setEndDate("");
    setFormError(null);
  };

  const startEdit = (loan: LoanEmi) => {
    const fallbackDay = getEffectiveEmiDay(loan);
    setEditingId(loan.id);
    setLoanName(loan.loan_name);
    setLender(loan.lender);
    setLoanType(loan.loan_type);
    setLinkedCardId(loan.linked_card_id);
    setPrincipal(loan.principal_amount ? String(loan.principal_amount) : "");
    setRate(loan.interest_rate_pct ? String(loan.interest_rate_pct) : "");
    setTenure(String(loan.tenure_months));
    setMonthlyEmi(String(loan.monthly_emi));
    setLastEmi(
      loan.last_emi_amount && loan.last_emi_amount > 0
        ? String(loan.last_emi_amount)
        : ""
    );
    setIsExistingLoan(
      loan.paid_installments > 0 || Boolean(loan.already_spent)
    );
    setAlreadySpent(Boolean(loan.already_spent));
    setPaid(String(loan.paid_installments));
    setLoanStartDate("");
    setEmiDay(fallbackDay > 0 ? String(fallbackDay) : "");
    setNextDate(loan.next_emi_date || "");
    setEndDate(loan.end_date || "");
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (loanType !== "GOLD_LOAN" && paidExceedsTenure) {
      setFormError(
        `Already paid EMIs (${rawPaidNum}) cannot exceed total tenure (${tenureNum} months).`
      );
      return;
    }
    if (loanType !== "GOLD_LOAN" && !dateRangeCheck.valid) {
      setFormError(
        dateRangeCheck.message ??
          "Start/Next EMI Date and End Date do not match the total tenure."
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
    const resolvedInterestRatePct =
      rate.trim() !== ""
        ? Math.max(0, Number(rate) || 0)
        : (estimatedRatePct ?? 0);
    const payload = {
      loan_name: loanName,
      lender,
      loan_type: loanType,
      linked_card_id: linkedCardId,
      principal_amount: principalNum,
      interest_rate_pct: resolvedInterestRatePct,
      tenure_months: loanType === "GOLD_LOAN" ? 1 : Number(tenure),
      monthly_emi: loanType === "GOLD_LOAN" ? 0 : Number(monthlyEmi),
      last_emi_amount:
        loanType === "GOLD_LOAN" ? 0 : lastEmi ? Number(lastEmi) || 0 : 0,
      paid_installments: loanType === "GOLD_LOAN" ? 0 : rawPaidNum,
      emi_day: loanType === "GOLD_LOAN" ? 0 : effectiveDayNum,
      next_emi_date: loanType === "GOLD_LOAN" ? "" : nextDate,
      end_date: endDate,
      already_spent: loanType === "GOLD_LOAN" ? false : alreadySpent,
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
          .filter((l) => l.loan_type !== "GOLD_LOAN")
          .reduce((s, l) => s + getCurrentLoanEmiAmount(l), 0)}
        stats={[
          {
            label: "Left to Pay",
            value: loans
              .filter((l) => l.status === "ACTIVE")
              .reduce(
                (s, l) =>
                  s +
                  (l.loan_type === "GOLD_LOAN"
                    ? l.principal_amount
                    : getLoanRemainingTotal(l)),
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
            label: "Add Loan",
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
                <FieldLabel>Lender / Bank (Optional)</FieldLabel>
                <Input
                  placeholder="e.g. HDFC Bank"
                  value={lender}
                  onChange={(e) => setLender(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>Loan Type</FieldLabel>
                <Select
                  value={loanType}
                  onChange={(e) => {
                    const nextType = e.target.value as LoanEmi["loan_type"];
                    setLoanType(nextType);
                    if (nextType !== "CC_EMI") setLinkedCardId("");
                  }}
                >
                  <option value="CC_EMI">Credit Card EMI</option>
                  <option value="PERSONAL_LOAN">Personal Loan</option>
                  <option value="HOME_LOAN">Home Loan</option>
                  <option value="AUTO_LOAN">Auto Loan</option>
                  <option value="GOLD_LOAN">Gold Loan</option>
                </Select>
              </div>
              {loanType === "CC_EMI" && (
                <div>
                  <FieldLabel>Linked Credit Card (Required)</FieldLabel>
                  <Select
                    value={linkedCardId}
                    onChange={(e) => setLinkedCardId(e.target.value)}
                    required
                  >
                    <option value="">Select a credit card</option>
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
              )}
              <div>
                <FieldLabel>
                  Principal Amount
                  {alreadySpent && loanType !== "GOLD_LOAN"
                    ? " (Optional)"
                    : " (Required)"}
                </FieldLabel>
                <Input
                  type="number"
                  min={alreadySpent && loanType !== "GOLD_LOAN" ? 0 : 0.01}
                  placeholder="0.00"
                  value={principal}
                  onChange={(e) => setPrincipal(e.target.value)}
                  required={!alreadySpent || loanType === "GOLD_LOAN"}
                  step="0.01"
                />
              </div>
              <div>
                <FieldLabel>Interest Rate % p.a. (Optional)</FieldLabel>
                <Input
                  type="number"
                  step="0.01"
                  placeholder={
                    estimatedRatePct !== null
                      ? `Auto (${estimatedRatePct}%)`
                      : "0.0"
                  }
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                />
                {estimatedRatePct !== null && (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                    {rate.trim() === "" ? (
                      <>
                        <span className="text-emerald-600 dark:text-emerald-400">
                          Auto: ~{estimatedRatePct}% p.a.
                          {totalInterestPreview > 0
                            ? ` (${formatCurrency(totalInterestPreview)} interest)`
                            : ""}
                        </span>
                        <button
                          type="button"
                          onClick={() => setRate(String(estimatedRatePct))}
                          className="font-medium text-brand-400 hover:underline"
                        >
                          Fill
                        </button>
                      </>
                    ) : (
                      Number(rate) !== estimatedRatePct && (
                        <button
                          type="button"
                          onClick={() => setRate(String(estimatedRatePct))}
                          className="font-medium text-brand-400 hover:underline"
                        >
                          Use EMI-calculated rate ({estimatedRatePct}%)
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
              {loanType !== "GOLD_LOAN" && (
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
              )}
              {loanType !== "GOLD_LOAN" && (
                <div>
                  <FieldLabel>Monthly EMI</FieldLabel>
                  <Input
                    type="number"
                    step="0.01"
                    min={0.01}
                    placeholder="0.00"
                    value={monthlyEmi}
                    onChange={(e) => setMonthlyEmi(e.target.value)}
                    required
                  />
                </div>
              )}
              {loanType !== "GOLD_LOAN" && (
                <div>
                  <FieldLabel>Last EMI Amount (Optional)</FieldLabel>
                  <Input
                    type="number"
                    step="0.01"
                    min={0}
                    placeholder="Same as monthly EMI"
                    value={lastEmi}
                    onChange={(e) => setLastEmi(e.target.value)}
                  />
                </div>
              )}
              {loanType !== "GOLD_LOAN" && (
                <div>
                  <FieldLabel>EMI Day (Optional)</FieldLabel>
                  <Select
                    value={emiDay}
                    onChange={(e) => {
                      const nextDayStr = e.target.value;
                      setEmiDay(nextDayStr);
                      const d = Number(nextDayStr);
                      if (d >= 1 && d <= 31 && !nextDate) {
                        setNextDate(getNextEmiDateForDay(d));
                      } else if (d >= 1 && d <= 31 && nextDate) {
                        setNextDate(getNextEmiDateForDay(d));
                      }
                    }}
                  >
                    <option value="">No Fixed Day</option>
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                      <option key={day} value={String(day)}>
                        {formatOrdinalDay(day)} of every month
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              {loanType !== "GOLD_LOAN" && (
                <div>
                  <FieldLabel>Next EMI Date (Optional)</FieldLabel>
                  <DatePicker
                    value={nextDate}
                    onChange={setNextDate}
                    allowClear
                    placeholder="Optional date"
                  />
                </div>
              )}
              <div>
                <FieldLabel>
                  {loanType === "GOLD_LOAN"
                    ? "Maturity Date (Required)"
                    : "End Date (Optional)"}
                </FieldLabel>
                <DatePicker
                  value={endDate}
                  onChange={setEndDate}
                  allowClear={loanType !== "GOLD_LOAN"}
                  placeholder={
                    loanType === "GOLD_LOAN"
                      ? "Select maturity date"
                      : "Select end date"
                  }
                  required={loanType === "GOLD_LOAN"}
                />
                {estimatedEndDate && endDate !== estimatedEndDate && (
                  <button
                    type="button"
                    onClick={() => setEndDate(estimatedEndDate)}
                    className="mt-1 text-[11px] font-medium text-brand-400 hover:underline"
                  >
                    Use estimated final date ({formatDate(estimatedEndDate)})
                  </button>
                )}
              </div>
              {loanType !== "GOLD_LOAN" && (
                <div>
                  <FieldLabel>
                    {isExistingLoan
                      ? "Original First EMI Date"
                      : "First EMI Date"}{" "}
                    (Optional helper)
                  </FieldLabel>
                  <DatePicker
                    value={loanStartDate}
                    onChange={(val) =>
                      syncFromFirstEmiDate(
                        val,
                        effectivePaidNum,
                        tenureNum,
                        effectiveDayNum
                      )
                    }
                    allowClear
                    placeholder="Auto-fills Next & End Date"
                  />
                </div>
              )}

              {loanType !== "GOLD_LOAN" && (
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

                  {(isExistingLoan || editingId || rawPaidNum > 0) && (
                    <div className="mt-3 space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                        <div>
                          <FieldLabel>
                            Already Paid EMIs (out of {tenureNum || 0})
                          </FieldLabel>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              aria-label="Decrease paid EMIs"
                              disabled={rawPaidNum <= 0}
                              onClick={() => {
                                const nextCount = Math.max(0, rawPaidNum - 1);
                                setPaid(String(nextCount));
                                if (loanStartDate) {
                                  syncFromFirstEmiDate(
                                    loanStartDate,
                                    nextCount,
                                    tenureNum,
                                    effectiveDayNum
                                  );
                                }
                                setFormError(null);
                              }}
                            >
                              −
                            </Button>
                            <Input
                              type="number"
                              min={0}
                              max={tenureNum > 0 ? tenureNum : undefined}
                              placeholder="e.g. 4"
                              value={paid}
                              onChange={(e) => {
                                const nextVal = e.target.value;
                                const nextCount = Math.max(
                                  0,
                                  Math.trunc(Number(nextVal) || 0)
                                );
                                setPaid(nextVal);
                                if (nextCount > 0) setIsExistingLoan(true);
                                if (loanStartDate) {
                                  syncFromFirstEmiDate(
                                    loanStartDate,
                                    nextCount,
                                    tenureNum,
                                    effectiveDayNum
                                  );
                                }
                                setFormError(null);
                              }}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              aria-label="Increase paid EMIs"
                              disabled={
                                tenureNum > 0 && rawPaidNum >= tenureNum
                              }
                              onClick={() => {
                                const nextCount =
                                  tenureNum > 0
                                    ? Math.min(tenureNum, rawPaidNum + 1)
                                    : rawPaidNum + 1;
                                setPaid(String(nextCount));
                                setIsExistingLoan(true);
                                if (loanStartDate) {
                                  syncFromFirstEmiDate(
                                    loanStartDate,
                                    nextCount,
                                    tenureNum,
                                    effectiveDayNum
                                  );
                                }
                                setFormError(null);
                              }}
                            >
                              +
                            </Button>
                          </div>
                        </div>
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
                            {remainingTotalPreview > 0 &&
                              ` (${formatCurrency(remainingTotalPreview)} left)`}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {loanType !== "GOLD_LOAN" && !dateRangeCheck.valid && (
                <div
                  role="alert"
                  className="sm:col-span-2 lg:col-span-4 flex flex-col gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    <div className="space-y-0.5">
                      <p className="font-semibold text-foreground">
                        Tenure &amp; date range mismatch
                      </p>
                      <p>{dateRangeCheck.message}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {dateRangeCheck.suggestedNextEmiDate && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setNextDate(dateRangeCheck.suggestedNextEmiDate!);
                          setFormError(null);
                        }}
                      >
                        Advance Next EMI to{" "}
                        {formatDate(dateRangeCheck.suggestedNextEmiDate)}
                      </Button>
                    )}
                    {dateRangeCheck.expectedEndDate && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEndDate(dateRangeCheck.expectedEndDate!);
                          setFormError(null);
                        }}
                      >
                        Set End Date to{" "}
                        {formatDate(dateRangeCheck.expectedEndDate)}
                      </Button>
                    )}
                    {dateRangeCheck.suggestedTotalTenure !== undefined &&
                      dateRangeCheck.suggestedTotalTenure > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setTenure(
                              String(dateRangeCheck.suggestedTotalTenure)
                            );
                            setFormError(null);
                          }}
                        >
                          Update Tenure to {dateRangeCheck.suggestedTotalTenure}{" "}
                          months
                        </Button>
                      )}
                  </div>
                </div>
              )}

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
                  disabled={
                    (loanType !== "GOLD_LOAN" && paidExceedsTenure) ||
                    (loanType !== "GOLD_LOAN" && !dateRangeCheck.valid) ||
                    (loanType === "GOLD_LOAN" && !endDate)
                  }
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

      <div
        className="glass inline-flex items-center gap-1 rounded-full p-1"
        role="tablist"
        aria-label="Loan records"
      >
        {(
          [
            ["ACTIVE", `Active (${activeLoans.length})`],
            ["HISTORY", `History (${closedLoans.length})`],
          ] as const
        ).map(([section, label]) => (
          <button
            key={section}
            type="button"
            role="tab"
            aria-selected={loanSection === section}
            onClick={() => setLoanSection(section)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
              loanSection === section
                ? "btn-red"
                : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {visibleLoans.length === 0 ? (
        <EmptyState
          icon={<Landmark className="h-6 w-6" />}
          title={
            loanSection === "HISTORY"
              ? "No Closed Loans Yet"
              : "No Active Loans or EMIs"
          }
          description={
            loanSection === "HISTORY"
              ? "Paid off or closed loans will appear here."
              : "Track personal, home, auto, and gold loans or credit card EMIs, and log monthly installments."
          }
          action={
            loanSection === "ACTIVE" ? (
              <Button size="sm" onClick={() => setShowForm(true)}>
                <Plus className="h-3.5 w-3.5" /> Add Loan / EMI
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div
          className={
            loanSection === "HISTORY"
              ? "space-y-2"
              : "grid grid-cols-1 gap-4 md:grid-cols-2"
          }
        >
          {visibleLoans.map((loan) => {
            const linkedCard = creditCards.find(
              (c) => c.id === loan.linked_card_id
            );
            const pct =
              loan.tenure_months > 0
                ? (loan.paid_installments / loan.tenure_months) * 100
                : 0;
            if (loanSection === "HISTORY") {
              return (
                <div
                  key={loan.id}
                  className="flex min-h-[62px] items-center gap-3 rounded-xl border border-border/70 bg-card/60 px-3 py-2.5 sm:px-4"
                >
                  <BankLogo
                    logoKey={linkedCard?.logo_key}
                    hint={
                      linkedCard
                        ? `${linkedCard.issuer} ${linkedCard.card_name}`
                        : loan.lender
                    }
                    kind={linkedCard ? "card" : "bank"}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {loan.loan_name}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {loanTypeLabel[loan.loan_type]}
                      {loan.lender ? ` · ${loan.lender}` : ""}
                      {loan.loan_type !== "GOLD_LOAN"
                        ? ` · ${loan.paid_installments}/${loan.tenure_months} EMIs paid`
                        : " · Closed"}
                      {` · ${loan.closed_at ? formatDateTime(loan.closed_at, timeFormat) : "Closure time not recorded"}`}
                    </p>
                  </div>
                  <Badge tone="success">Closed</Badge>
                  <div className="flex shrink-0 items-center">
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
                </div>
              );
            }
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
                        {[
                          loanTypeLabel[loan.loan_type],
                          loan.lender || linkedCard?.card_name || "",
                          loan.interest_rate_pct > 0
                            ? `${loan.interest_rate_pct}% p.a.`
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" · ") || loan.loan_type.replace(/_/g, " ")}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    {loan.already_spent && loan.loan_type !== "GOLD_LOAN" && (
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
                  <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4 md:grid-cols-2 xl:grid-cols-4">
                    <div>
                      <span className="text-muted-foreground">
                        {loan.remaining_installments === 1 &&
                        loan.last_emi_amount &&
                        loan.last_emi_amount > 0
                          ? "Final EMI"
                          : loan.loan_type === "GOLD_LOAN"
                            ? "Outstanding principal"
                            : "Monthly EMI"}
                      </span>
                      <p className="text-base font-bold tabular-nums">
                        {formatCurrency(
                          loan.loan_type === "GOLD_LOAN"
                            ? loan.principal_amount
                            : getCurrentLoanEmiAmount(loan) || loan.monthly_emi
                        )}
                      </p>
                      {loan.loan_type !== "GOLD_LOAN" &&
                        loan.last_emi_amount !== undefined &&
                        loan.last_emi_amount > 0 &&
                        loan.last_emi_amount !== loan.monthly_emi &&
                        loan.remaining_installments > 1 && (
                          <span className="block text-[10px] text-muted-foreground">
                            Last EMI: {formatCurrency(loan.last_emi_amount)}
                          </span>
                        )}
                    </div>
                    {loan.loan_type !== "GOLD_LOAN" && (
                      <div>
                        <span className="text-muted-foreground">Principal</span>
                        <p className="font-semibold tabular-nums">
                          {loan.principal_amount === 0
                            ? loan.already_spent
                              ? "Already spent"
                              : "Not set"
                            : formatCurrency(loan.principal_amount)}
                        </p>
                      </div>
                    )}
                    <div>
                      <span className="text-muted-foreground">Left to Pay</span>
                      <p className="font-semibold tabular-nums">
                        {formatCurrency(
                          loan.loan_type === "GOLD_LOAN"
                            ? loan.principal_amount
                            : getLoanRemainingTotal(loan)
                        )}
                      </p>
                    </div>
                    {loan.loan_type === "GOLD_LOAN" ? (
                      <div>
                        <span className="text-muted-foreground">
                          Maturity date
                        </span>
                        <p className="font-semibold">
                          {loan.end_date
                            ? formatDate(loan.end_date)
                            : "Not set"}
                        </p>
                      </div>
                    ) : (
                      (loan.next_emi_date || getEffectiveEmiDay(loan) > 0) && (
                        <div>
                          <span className="text-muted-foreground">
                            Next EMI
                          </span>
                          {loan.next_emi_date && (
                            <p className="font-semibold">
                              {formatDate(loan.next_emi_date)}
                            </p>
                          )}
                          {getEffectiveEmiDay(loan) > 0 && (
                            <span className="block text-[10px] text-muted-foreground">
                              Every month ·{" "}
                              {formatOrdinalDay(getEffectiveEmiDay(loan))}
                            </span>
                          )}
                        </div>
                      )
                    )}
                  </div>

                  {loan.loan_type !== "GOLD_LOAN" && (
                    <div className="space-y-1">
                      <div className="flex flex-wrap justify-between gap-1 text-[11px] text-muted-foreground">
                        <span>
                          Paid: {loan.paid_installments} / {loan.tenure_months}{" "}
                          months
                        </span>
                        <span>
                          {loan.remaining_installments} remaining
                          {loan.end_date
                            ? ` · Ends ${formatDate(loan.end_date)}`
                            : ""}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-brand-500"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {loan.status === "ACTIVE" &&
                    loan.loan_type === "GOLD_LOAN" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          disabled={isPending}
                          onClick={() => {
                            setGoldPaymentLoanId(loan.id);
                            setGoldPaymentAmount("");
                            setGoldPaymentSourceId(primaryDebitId);
                            setGoldPaymentError(null);
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />{" "}
                          Record Payment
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
                    )}
                  {goldPaymentLoanId === loan.id &&
                    loan.status === "ACTIVE" && (
                      <div className="space-y-3 rounded-xl border border-border/70 bg-background/50 p-3">
                        <div>
                          <FieldLabel>Principal Payment Amount</FieldLabel>
                          <p className="mb-1 text-[11px] text-muted-foreground">
                            Outstanding principal:{" "}
                            {formatCurrency(loan.principal_amount)}. This
                            payment will be recorded as an expense and reduce
                            the balance.
                          </p>
                          <Input
                            type="number"
                            min="0.01"
                            max={loan.principal_amount}
                            step="0.01"
                            placeholder="Amount paid"
                            value={goldPaymentAmount}
                            onChange={(e) => {
                              setGoldPaymentAmount(e.target.value);
                              setGoldPaymentError(null);
                            }}
                          />
                        </div>
                        <div>
                          <FieldLabel>Paid From</FieldLabel>
                          <Select
                            value={goldPaymentSourceId}
                            onChange={(e) => {
                              setGoldPaymentSourceId(e.target.value);
                              setGoldPaymentError(null);
                            }}
                          >
                            <option value="">
                              Select a bank account or card
                            </option>
                            {debitAccounts.map((account) => (
                              <option
                                key={account.id}
                                value={account.id}
                                data-bank-logo={account.logo_key || ""}
                                data-bank-hint={`${account.bank_name} ${account.account_name}`}
                                data-bank-kind="bank"
                              >
                                {account.bank_name} · {account.account_name}
                                {account.last4 ? ` (••${account.last4})` : ""}
                              </option>
                            ))}
                            {creditCards.map((card) => (
                              <option
                                key={card.id}
                                value={card.id}
                                data-bank-logo={card.logo_key || ""}
                                data-bank-hint={`${card.issuer} ${card.card_name}`}
                                data-bank-kind="card"
                              >
                                {card.issuer} · {card.card_name}
                                {card.last4 ? ` (••${card.last4})` : ""}
                              </option>
                            ))}
                          </Select>
                        </div>
                        {goldPaymentError && (
                          <p role="alert" className="text-xs text-destructive">
                            {goldPaymentError}
                          </p>
                        )}
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            className="flex-1"
                            loading={isPending}
                            disabled={
                              isPending ||
                              !goldPaymentSourceId ||
                              !(Number(goldPaymentAmount) > 0) ||
                              Number(goldPaymentAmount) > loan.principal_amount
                            }
                            onClick={() =>
                              startTransition(async () => {
                                try {
                                  await recordGoldLoanPaymentAction(loan.id, {
                                    amount: Number(goldPaymentAmount),
                                    source_account_id: goldPaymentSourceId,
                                  });
                                  setGoldPaymentLoanId(null);
                                  setGoldPaymentAmount("");
                                } catch (error) {
                                  setGoldPaymentError(
                                    getActionErrorMessage(
                                      error,
                                      "Failed to record gold loan payment."
                                    )
                                  );
                                }
                              })
                            }
                          >
                            Confirm Payment
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isPending}
                            onClick={() => {
                              setGoldPaymentLoanId(null);
                              setGoldPaymentError(null);
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}
                  {loan.status === "ACTIVE" &&
                    loan.loan_type !== "GOLD_LOAN" &&
                    (payingLoanId === loan.id ? (
                      <div className="space-y-2">
                        {(paySourceId || Number(payCount) <= 1) && (
                          <div>
                            <FieldLabel>Amount Paid for This EMI</FieldLabel>
                            <p className="mb-1 text-[11px] text-muted-foreground">
                              Scheduled amount:{" "}
                              {formatCurrency(
                                getCurrentLoanEmiAmount(loan) ||
                                  loan.monthly_emi
                              )}
                            </p>
                            <Input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={payAmount}
                              onChange={(e) => setPayAmount(e.target.value)}
                              required
                            />
                          </div>
                        )}
                        {Number(payCount) === 1 &&
                          loan.remaining_installments > 1 &&
                          Number(payAmount) > 0 &&
                          Math.abs(
                            (Number(payAmount) || 0) -
                              getCurrentLoanEmiAmount(loan)
                          ) > 0.009 && (
                            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-border/70 bg-background/50 px-3 py-2.5 text-xs">
                              <input
                                type="checkbox"
                                checked={updateMonthlyEmi}
                                onChange={(e) =>
                                  setUpdateMonthlyEmi(e.target.checked)
                                }
                                className="mt-0.5 h-4 w-4 shrink-0 accent-brand-500"
                              />
                              <span>
                                Update this loan’s monthly EMI to{" "}
                                {formatCurrency(Number(payAmount))} for future
                                installments
                              </span>
                            </label>
                          )}
                        <Select
                          value={paySourceId}
                          onChange={(e) => {
                            const nextSource = e.target.value;
                            setPaySourceId(nextSource);
                            if (nextSource) setPayCount("1");
                          }}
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
                        {!paySourceId && loan.remaining_installments > 1 && (
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-background/50 px-2.5 py-1.5 text-xs">
                            <span className="text-muted-foreground">
                              Mark past EMIs paid:
                            </span>
                            <Input
                              type="number"
                              min={1}
                              max={loan.remaining_installments}
                              value={payCount}
                              onChange={(e) => {
                                setPayCount(e.target.value);
                                if (Number(e.target.value) > 1) {
                                  setUpdateMonthlyEmi(false);
                                }
                              }}
                              className="h-8 w-20 text-center text-xs"
                            />
                          </div>
                        )}
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            className="flex-1"
                            disabled={
                              isPending ||
                              (!paySourceId && Number(payCount) > 1
                                ? false
                                : !(Number(payAmount) > 0))
                            }
                            onClick={() =>
                              startTransition(async () => {
                                const countNum = !paySourceId
                                  ? Math.min(
                                      loan.remaining_installments,
                                      Math.max(
                                        1,
                                        Math.trunc(Number(payCount) || 1)
                                      )
                                    )
                                  : 1;
                                await payLoanInstallmentAction(
                                  loan.id,
                                  paySourceId,
                                  countNum,
                                  countNum === 1
                                    ? Number(payAmount)
                                    : undefined,
                                  updateMonthlyEmi
                                );
                                setPayingLoanId(null);
                                setPayCount("1");
                                setPayAmount("");
                                setUpdateMonthlyEmi(false);
                              })
                            }
                          >
                            {!paySourceId && Number(payCount) > 1
                              ? `Mark ${Math.min(loan.remaining_installments, Math.trunc(Number(payCount) || 1))} EMIs Paid`
                              : "Confirm EMI Paid"}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setPayingLoanId(null);
                              setPayCount("1");
                              setPayAmount("");
                              setUpdateMonthlyEmi(false);
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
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
                            setPayCount("1");
                            setPayAmount(
                              String(
                                getCurrentLoanEmiAmount(loan) ||
                                  loan.monthly_emi
                              )
                            );
                            setUpdateMonthlyEmi(false);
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
