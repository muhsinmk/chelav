"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronRight,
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
import { cn, formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import type { CreditCard, DebitAccount, LoanEmi } from "@/types/finance";
import { BankLogo } from "./ui/bank-logo";
import { CurrencyAmount } from "./ui/currency";
import { DatePicker } from "./ui/date-picker";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  Select,
} from "./ui/primitives";
import { PageHero, useCommonActions } from "./ui/page-hero";
import { useTimeFormat } from "./ui/time-format-store";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { ModalDialog } from "./ui/modal-dialog";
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
  const loanTypeTheme: Record<
    LoanEmi["loan_type"],
    { bar: string; glow: string; chip: string }
  > = {
    CC_EMI: {
      bar: "from-brand-500 to-rose-400",
      glow: "from-brand-500/18 via-rose-500/5 to-transparent",
      chip: "border-brand-500/25 bg-brand-500/12 text-brand-400",
    },
    GOLD_LOAN: {
      bar: "from-amber-500 to-yellow-400",
      glow: "from-amber-500/18 via-yellow-500/5 to-transparent",
      chip: "border-amber-500/25 bg-amber-500/12 text-amber-500 dark:text-amber-400",
    },
    PERSONAL_LOAN: {
      bar: "from-cyan-500 to-sky-400",
      glow: "from-cyan-500/16 via-sky-500/5 to-transparent",
      chip: "border-cyan-500/25 bg-cyan-500/12 text-cyan-600 dark:text-cyan-400",
    },
    HOME_LOAN: {
      bar: "from-emerald-500 to-teal-400",
      glow: "from-emerald-500/16 via-teal-500/5 to-transparent",
      chip: "border-emerald-500/25 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    },
    AUTO_LOAN: {
      bar: "from-indigo-500 to-violet-400",
      glow: "from-indigo-500/18 via-violet-500/5 to-transparent",
      chip: "border-indigo-500/25 bg-indigo-500/12 text-indigo-500 dark:text-indigo-400",
    },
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
  const [creditMode, setCreditMode] = useState<"BANK" | "CASH" | "NONE">(
    "NONE"
  );
  const [creditAccountId, setCreditAccountId] = useState("");
  const [creditBalanceOnCreate, setCreditBalanceOnCreate] = useState(false);
  const [notes, setNotes] = useState("");
  const [detailsLoanId, setDetailsLoanId] = useState<string | null>(null);
  const [pendingEditPayload, setPendingEditPayload] = useState<{
    loan_name: string;
    lender: string;
    loan_type: LoanEmi["loan_type"];
    linked_card_id: string;
    principal_amount: number;
    interest_rate_pct: number;
    tenure_months: number;
    monthly_emi: number;
    last_emi_amount: number;
    paid_installments: number;
    emi_day: number;
    next_emi_date: string;
    end_date: string;
    already_spent: boolean;
    credit_mode: "BANK" | "CASH" | "NONE";
    credit_account_id: string;
    credit_balance_on_create: boolean;
    notes: string;
  } | null>(null);

  const sortedDebitAccounts = [...debitAccounts].sort(
    (a, b) => Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary))
  );
  const defaultBankId = sortedDebitAccounts[0]?.id || primaryDebitId || "";
  const detailsLoan = detailsLoanId
    ? (loans.find((l) => l.id === detailsLoanId) ?? null)
    : null;

  const getCreditAccountShortLabel = (loan: LoanEmi) => {
    if (loan.credit_mode === "CASH") return "Cash In Hand";
    if (loan.credit_mode === "BANK") {
      const acc = debitAccounts.find((a) => a.id === loan.credit_account_id);
      if (acc) {
        return `${acc.bank_name}${acc.last4 ? ` (••${acc.last4})` : ""}`;
      }
      return "Primary Bank Account";
    }
    return "Not linked";
  };

  const getCreditAccountLabel = (loan: LoanEmi) => {
    if (loan.credit_mode === "CASH") return "Cash in Hand";
    if (loan.credit_mode === "BANK") {
      const acc = debitAccounts.find((a) => a.id === loan.credit_account_id);
      if (acc) {
        return `${acc.bank_name} · ${acc.account_name}${
          acc.last4 ? ` (••${acc.last4})` : ""
        }${acc.is_primary ? " · Primary" : ""}`;
      }
      return "Linked Bank Account";
    }
    return loan.already_spent ? "Already spent · None" : "Not linked";
  };

  const getPreferredSourceId = (loan: LoanEmi) => {
    if (loan.credit_mode === "BANK" && loan.credit_account_id) {
      return loan.credit_account_id;
    }
    if (loan.linked_card_id) return loan.linked_card_id;
    return defaultBankId;
  };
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
    setCreditMode("NONE");
    setCreditAccountId(defaultBankId);
    setCreditBalanceOnCreate(false);
    setNotes("");
    setPendingEditPayload(null);
    setFormError(null);
  };

  const applyLoanStageSelection = (existing: boolean) => {
    setIsExistingLoan(existing);
    if (existing) {
      setAlreadySpent(true);
      if (paid === "0") setPaid("");
      setCreditBalanceOnCreate(false);
    } else {
      setAlreadySpent(false);
      setPaid("0");
      if (loanType !== "CC_EMI") {
        setCreditMode(defaultBankId ? "BANK" : "CASH");
        setCreditAccountId(defaultBankId);
        setCreditBalanceOnCreate(true);
      } else {
        setCreditBalanceOnCreate(false);
      }
    }
    setFormError(null);
  };

  const applyLoanTypeSelection = (nextType: LoanEmi["loan_type"]) => {
    setLoanType(nextType);
    if (nextType !== "CC_EMI") setLinkedCardId("");
    if (!editingId) {
      if (nextType === "CC_EMI") {
        setCreditMode("NONE");
        setCreditAccountId(defaultBankId);
        setCreditBalanceOnCreate(false);
      } else {
        setCreditMode(defaultBankId ? "BANK" : "CASH");
        setCreditAccountId(defaultBankId);
        setCreditBalanceOnCreate(!isExistingLoan && !alreadySpent);
      }
    }
    setFormError(null);
  };

  const startEdit = (loan: LoanEmi) => {
    const fallbackDay = getEffectiveEmiDay(loan);
    const resolvedMode =
      loan.credit_mode === "BANK" || loan.credit_mode === "CASH"
        ? loan.credit_mode
        : "NONE";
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
    setCreditMode(resolvedMode);
    setCreditAccountId(
      resolvedMode === "BANK"
        ? loan.credit_account_id || defaultBankId
        : defaultBankId
    );
    setCreditBalanceOnCreate(false);
    setNotes(loan.notes || "");
    setPendingEditPayload(null);
    setDetailsLoanId(null);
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
    if (creditMode === "BANK" && !creditAccountId) {
      setFormError("Select a bank account or switch to Cash / None.");
      return;
    }
    if (loanType === "GOLD_LOAN" && !endDate) {
      setFormError("Select the gold loan maturity date.");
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
    const resolvedCreditMode =
      creditMode === "BANK" && !creditAccountId ? "NONE" : creditMode;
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
      already_spent: alreadySpent,
      credit_mode: resolvedCreditMode,
      credit_account_id: resolvedCreditMode === "BANK" ? creditAccountId : "",
      credit_balance_on_create:
        !editingId &&
        !alreadySpent &&
        resolvedCreditMode !== "NONE" &&
        principalNum > 0
          ? creditBalanceOnCreate
          : false,
      notes: notes.trim(),
    };

    if (editingId) {
      setPendingEditPayload(payload);
      return;
    }

    startTransition(async () => {
      try {
        await addLoanEmiAction(payload);
        resetForm();
      } catch (err) {
        setFormError(getActionErrorMessage(err, "Failed to save loan."));
      }
    });
  };

  return (
    <div className="space-y-4 sm:space-y-5">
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
              resetForm();
              setShowForm(true);
            },
          },
          common.expense,
          common.transfer,
          common.more,
        ]}
      />

      <ModalDialog
        open={showForm}
        onClose={() => {
          if (!isPending && !pendingEditPayload) resetForm();
        }}
        disabled={isPending || Boolean(pendingEditPayload)}
        size="xl"
        noBodyPadding
        eyebrow={editingId ? "Update Schedule" : "Guided Setup"}
        title={editingId ? "Edit Loan / EMI" : "Add Loan or EMI"}
      >
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6 lg:px-7 lg:py-5">
            {/* Step 1 & Step 2 Header Bar */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
              {/* Step 1: New vs Existing */}
              <div className="space-y-2 lg:col-span-4">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  1 · Loan Stage
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => applyLoanStageSelection(false)}
                    className={`rounded-2xl border px-3 py-2.5 text-left transition-all ${
                      !isExistingLoan
                        ? "border-brand-500/80 bg-brand-500/12 shadow-sm"
                        : "border-border/70 bg-background/40 hover:border-border hover:bg-accent/40"
                    }`}
                  >
                    <p className="text-xs font-bold text-foreground">
                      New Loan
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                      0 EMIs paid
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyLoanStageSelection(true)}
                    className={`rounded-2xl border px-3 py-2.5 text-left transition-all ${
                      isExistingLoan
                        ? "border-brand-500/80 bg-brand-500/12 shadow-sm"
                        : "border-border/70 bg-background/40 hover:border-border hover:bg-accent/40"
                    }`}
                  >
                    <p className="text-xs font-bold text-foreground">
                      Existing
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                      Track paid EMIs
                    </p>
                  </button>
                </div>
              </div>

              {/* Step 2: Loan Type */}
              <div className="space-y-2 lg:col-span-8">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  2 · Select Loan Type
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                  {(
                    [
                      ["CC_EMI", "Credit Card EMI", "Card installment"],
                      ["GOLD_LOAN", "Gold Loan", "Pledged gold"],
                      ["PERSONAL_LOAN", "Personal Loan", "Bank / NBFC"],
                      ["HOME_LOAN", "Home Loan", "Housing EMI"],
                      ["AUTO_LOAN", "Auto Loan", "Vehicle EMI"],
                    ] as const
                  ).map(([typeVal, title, subtitle]) => {
                    const active = loanType === typeVal;
                    return (
                      <button
                        key={typeVal}
                        type="button"
                        onClick={() => applyLoanTypeSelection(typeVal)}
                        className={`rounded-2xl border px-3 py-2.5 text-left transition-all ${
                          active
                            ? "border-brand-500/80 bg-brand-500/12 shadow-sm"
                            : "border-border/70 bg-background/40 hover:border-border hover:bg-accent/40"
                        }`}
                      >
                        <p className="truncate text-xs font-semibold text-foreground">
                          {title}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                          {subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Step 3: Two-Column Workspace on Desktop */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
              {/* Left Column: Loan Info, Financials & Schedule */}
              <div className="space-y-4 lg:col-span-7">
                <div className="space-y-4 rounded-2xl border border-border/70 bg-background/35 p-4">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    3 · {loanTypeLabel[loanType]} Details
                  </span>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <FieldLabel>Loan / EMI Name</FieldLabel>
                      <Input
                        placeholder={
                          loanType === "CC_EMI"
                            ? "e.g. MacBook / Phone EMI"
                            : loanType === "GOLD_LOAN"
                              ? "e.g. Federal Gold Loan"
                              : loanType === "HOME_LOAN"
                                ? "e.g. Home Construction Loan"
                                : loanType === "AUTO_LOAN"
                                  ? "e.g. Car Loan"
                                  : "e.g. HDFC Personal Loan"
                        }
                        value={loanName}
                        onChange={(e) => setLoanName(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <FieldLabel>
                        {loanType === "GOLD_LOAN"
                          ? "Bank / Jeweller (Optional)"
                          : "Lender / Bank (Optional)"}
                      </FieldLabel>
                      <Input
                        placeholder={
                          loanType === "GOLD_LOAN"
                            ? "e.g. Federal Bank"
                            : "e.g. HDFC Bank"
                        }
                        value={lender}
                        onChange={(e) => setLender(e.target.value)}
                      />
                    </div>

                    {loanType === "CC_EMI" && (
                      <div className="sm:col-span-2">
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
                  </div>

                  <div
                    className={`grid grid-cols-1 gap-3.5 sm:grid-cols-2 ${
                      loanType === "GOLD_LOAN"
                        ? "lg:grid-cols-3"
                        : "lg:grid-cols-3"
                    }`}
                  >
                    <div>
                      <FieldLabel>
                        {loanType === "GOLD_LOAN"
                          ? "Principal Amount (Required)"
                          : alreadySpent
                            ? "Principal (Optional)"
                            : "Principal (Required)"}
                      </FieldLabel>
                      <Input
                        type="number"
                        min={
                          alreadySpent && loanType !== "GOLD_LOAN" ? 0 : 0.01
                        }
                        placeholder="0.00"
                        value={principal}
                        onChange={(e) => setPrincipal(e.target.value)}
                        required={!alreadySpent || loanType === "GOLD_LOAN"}
                        step="0.01"
                      />
                    </div>

                    <div>
                      <FieldLabel>Interest % p.a.</FieldLabel>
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
                                Auto: ~{estimatedRatePct}%
                                {totalInterestPreview > 0
                                  ? ` (${formatCurrency(totalInterestPreview)})`
                                  : ""}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setRate(String(estimatedRatePct))
                                }
                                className="font-medium text-brand-400 hover:underline"
                              >
                                Fill
                              </button>
                            </>
                          ) : (
                            Number(rate) !== estimatedRatePct && (
                              <button
                                type="button"
                                onClick={() =>
                                  setRate(String(estimatedRatePct))
                                }
                                className="font-medium text-brand-400 hover:underline"
                              >
                                Use {estimatedRatePct}%
                              </button>
                            )
                          )}
                        </div>
                      )}
                    </div>

                    {loanType === "GOLD_LOAN" ? (
                      <div>
                        <FieldLabel>Maturity Date (Required)</FieldLabel>
                        <DatePicker
                          value={endDate}
                          onChange={setEndDate}
                          allowClear={false}
                          placeholder="Select maturity date"
                          required
                        />
                      </div>
                    ) : (
                      <>
                        <div>
                          <FieldLabel>Tenure (Months)</FieldLabel>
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
                            step="0.01"
                            min={0.01}
                            placeholder="0.00"
                            value={monthlyEmi}
                            onChange={(e) => setMonthlyEmi(e.target.value)}
                            required
                          />
                        </div>
                        <div>
                          <FieldLabel>Last EMI (Optional)</FieldLabel>
                          <Input
                            type="number"
                            step="0.01"
                            min={0}
                            placeholder="Same as EMI"
                            value={lastEmi}
                            onChange={(e) => setLastEmi(e.target.value)}
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {loanType !== "GOLD_LOAN" && (
                  <div className="space-y-3.5 rounded-2xl border border-border/70 bg-background/35 p-4">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Repayment Schedule Dates
                    </span>
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <div>
                        <FieldLabel>EMI Day (Optional)</FieldLabel>
                        <Select
                          value={emiDay}
                          onChange={(e) => {
                            const nextDayStr = e.target.value;
                            setEmiDay(nextDayStr);
                            const d = Number(nextDayStr);
                            if (d >= 1 && d <= 31) {
                              setNextDate(getNextEmiDateForDay(d));
                            }
                          }}
                        >
                          <option value="">No Fixed Day</option>
                          {Array.from({ length: 31 }, (_, i) => i + 1).map(
                            (day) => (
                              <option key={day} value={String(day)}>
                                {formatOrdinalDay(day)} of every month
                              </option>
                            )
                          )}
                        </Select>
                      </div>
                      <div>
                        <FieldLabel>Next EMI Date (Optional)</FieldLabel>
                        <DatePicker
                          value={nextDate}
                          onChange={setNextDate}
                          allowClear
                          placeholder="Optional date"
                        />
                      </div>
                      <div>
                        <FieldLabel>End Date (Optional)</FieldLabel>
                        <DatePicker
                          value={endDate}
                          onChange={setEndDate}
                          allowClear
                          placeholder="Select end date"
                        />
                        {estimatedEndDate && endDate !== estimatedEndDate && (
                          <button
                            type="button"
                            onClick={() => setEndDate(estimatedEndDate)}
                            className="mt-1 text-[11px] font-medium text-brand-400 hover:underline"
                          >
                            Use estimated ({formatDate(estimatedEndDate)})
                          </button>
                        )}
                      </div>
                      <div>
                        <FieldLabel>
                          {isExistingLoan
                            ? "Original First EMI Date"
                            : "First EMI Date"}{" "}
                          (Helper)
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
                    </div>

                    {!dateRangeCheck.valid && (
                      <div
                        role="alert"
                        className="flex flex-col gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200"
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
                        <div className="flex flex-wrap items-center gap-2">
                          {dateRangeCheck.suggestedNextEmiDate && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setNextDate(
                                  dateRangeCheck.suggestedNextEmiDate!
                                );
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
                                Update Tenure to{" "}
                                {dateRangeCheck.suggestedTotalTenure} mo
                              </Button>
                            )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Column: Account Link, Progress & Notes */}
              <div className="space-y-4 lg:col-span-5">
                {loanType === "GOLD_LOAN" ? (
                  <div className="space-y-3 rounded-2xl border border-amber-500/35 bg-amber-500/5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-foreground">
                        Account Used for Gold Loan
                      </span>
                      <Badge tone="neutral">Auto-sets Credit</Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Selecting the account used here automatically sets this
                      loan’s Credit Account.
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ["BANK", "Bank Account"],
                          ["CASH", "Cash"],
                          ["NONE", "None / Other"],
                        ] as const
                      ).map(([modeVal, modeLabel]) => (
                        <button
                          key={modeVal}
                          type="button"
                          onClick={() => {
                            setCreditMode(modeVal);
                            if (modeVal === "BANK" && !creditAccountId) {
                              setCreditAccountId(defaultBankId);
                            }
                            if (modeVal === "NONE") {
                              setCreditBalanceOnCreate(false);
                            } else if (!editingId && !isExistingLoan) {
                              setCreditBalanceOnCreate(true);
                            }
                            setFormError(null);
                          }}
                          className={`rounded-xl border px-2 py-2 text-xs font-medium transition-colors ${
                            creditMode === modeVal
                              ? "btn-red border-transparent"
                              : "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {modeLabel}
                        </button>
                      ))}
                    </div>
                    {creditMode === "BANK" && (
                      <Select
                        value={creditAccountId}
                        onChange={(e) => {
                          setCreditAccountId(e.target.value);
                          setFormError(null);
                        }}
                        required
                      >
                        <option value="">Select bank account</option>
                        {sortedDebitAccounts.map((acc) => (
                          <option
                            key={acc.id}
                            value={acc.id}
                            data-bank-logo={acc.logo_key || ""}
                            data-bank-hint={`${acc.bank_name} ${acc.account_name}`}
                            data-bank-kind="bank"
                          >
                            {acc.bank_name} · {acc.account_name}
                            {acc.last4 ? ` (••${acc.last4})` : ""}
                            {acc.is_primary ? " (★ Primary)" : ""}
                          </option>
                        ))}
                      </Select>
                    )}
                    {!editingId &&
                      !alreadySpent &&
                      (creditMode === "BANK" || creditMode === "CASH") && (
                        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border/60 bg-background/60 px-3 py-2 text-xs">
                          <input
                            type="checkbox"
                            checked={creditBalanceOnCreate}
                            onChange={(e) =>
                              setCreditBalanceOnCreate(e.target.checked)
                            }
                            className="h-4 w-4 shrink-0 accent-brand-500"
                          />
                          <span className="text-muted-foreground">
                            Credit{" "}
                            <strong className="text-foreground">
                              {principalNum > 0
                                ? formatCurrency(principalNum)
                                : "loan amount"}
                            </strong>{" "}
                            to{" "}
                            {creditMode === "CASH"
                              ? "Cash balance"
                              : "selected bank account"}{" "}
                            now
                          </span>
                        </label>
                      )}
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border/60 bg-background/50 px-3 py-2 text-xs">
                      <input
                        type="checkbox"
                        checked={alreadySpent}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setAlreadySpent(checked);
                          if (checked) setCreditBalanceOnCreate(false);
                        }}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-brand-500"
                      />
                      <span className="leading-relaxed text-muted-foreground">
                        <strong className="font-semibold text-foreground">
                          Loan amount already used / spent
                        </strong>
                        <span className="block text-[11px]">
                          Excludes from Hero Principal total while still
                          tracking your gold loan balance &amp; linked bank
                          account.
                        </span>
                      </span>
                    </label>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-2xl border border-border/70 bg-background/35 p-4">
                    <div>
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Credit / Disbursement Account
                      </span>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Where were the loan funds received or linked?
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ["BANK", "Bank Account"],
                          ["CASH", "Cash"],
                          ["NONE", "None / Spent"],
                        ] as const
                      ).map(([modeVal, modeLabel]) => (
                        <button
                          key={modeVal}
                          type="button"
                          onClick={() => {
                            setCreditMode(modeVal);
                            if (modeVal === "BANK" && !creditAccountId) {
                              setCreditAccountId(defaultBankId);
                            }
                            if (modeVal === "NONE") {
                              setCreditBalanceOnCreate(false);
                            } else if (!editingId && !alreadySpent) {
                              setCreditBalanceOnCreate(loanType !== "CC_EMI");
                            }
                            setFormError(null);
                          }}
                          className={`rounded-xl border px-2 py-2 text-xs font-medium transition-colors ${
                            creditMode === modeVal
                              ? "btn-red border-transparent"
                              : "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {modeLabel}
                        </button>
                      ))}
                    </div>

                    {creditMode === "BANK" && (
                      <Select
                        value={creditAccountId}
                        onChange={(e) => {
                          setCreditAccountId(e.target.value);
                          setFormError(null);
                        }}
                        required
                      >
                        <option value="">Select bank account</option>
                        {sortedDebitAccounts.map((acc) => (
                          <option
                            key={acc.id}
                            value={acc.id}
                            data-bank-logo={acc.logo_key || ""}
                            data-bank-hint={`${acc.bank_name} ${acc.account_name}`}
                            data-bank-kind="bank"
                          >
                            {acc.bank_name} · {acc.account_name}
                            {acc.last4 ? ` (••${acc.last4})` : ""}
                            {acc.is_primary ? " (★ Primary)" : ""}
                          </option>
                        ))}
                      </Select>
                    )}

                    {!editingId &&
                      !alreadySpent &&
                      (creditMode === "BANK" || creditMode === "CASH") && (
                        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border/60 bg-background/60 px-3 py-2 text-xs">
                          <input
                            type="checkbox"
                            checked={creditBalanceOnCreate}
                            onChange={(e) =>
                              setCreditBalanceOnCreate(e.target.checked)
                            }
                            className="h-4 w-4 shrink-0 accent-brand-500"
                          />
                          <span className="text-muted-foreground">
                            Credit{" "}
                            <strong className="text-foreground">
                              {principalNum > 0
                                ? formatCurrency(principalNum)
                                : "principal"}
                            </strong>{" "}
                            to{" "}
                            {creditMode === "CASH"
                              ? "Cash balance"
                              : "selected bank account"}{" "}
                            now
                          </span>
                        </label>
                      )}

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border/60 bg-background/50 px-3 py-2.5 text-xs">
                      <input
                        type="checkbox"
                        checked={alreadySpent}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setAlreadySpent(checked);
                          if (checked) setCreditBalanceOnCreate(false);
                        }}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-brand-500"
                      />
                      <span className="leading-relaxed text-muted-foreground">
                        <strong className="font-semibold text-foreground">
                          Loan amount already spent
                        </strong>
                        <span className="block text-[11px]">
                          Track EMIs only without adding to Principal total.
                        </span>
                      </span>
                    </label>
                  </div>
                )}

                {loanType !== "GOLD_LOAN" &&
                  (isExistingLoan || editingId || rawPaidNum > 0) && (
                    <div className="space-y-3 rounded-2xl border border-border/70 bg-background/35 p-4">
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
                          disabled={tenureNum > 0 && rawPaidNum >= tenureNum}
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
                      <div
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          paidExceedsTenure
                            ? "border-rose-500/40 bg-rose-500/10 text-rose-500 dark:text-rose-400"
                            : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        {paidExceedsTenure ? (
                          <span>
                            Paid EMIs ({rawPaidNum}) cannot exceed tenure (
                            {tenureNum}).
                          </span>
                        ) : (
                          <span>
                            <strong>
                              {effectivePaidNum} / {tenureNum}
                            </strong>{" "}
                            paid · <strong>{remainingPreview} remaining</strong>
                            {remainingTotalPreview > 0 &&
                              ` (${formatCurrency(remainingTotalPreview)} left)`}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                <div className="space-y-3 rounded-2xl border border-border/70 bg-background/35 p-4">
                  <div>
                    <FieldLabel>Notes / Reference (Optional)</FieldLabel>
                    <Input
                      placeholder={
                        loanType === "GOLD_LOAN"
                          ? "e.g. 24g ornaments, locker receipt #"
                          : "e.g. Agreement ref or processing notes"
                      }
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>

                  {loanType !== "GOLD_LOAN" && remainingTotalPreview > 0 && (
                    <div className="flex items-center justify-between rounded-xl border border-border/60 bg-background/50 px-3 py-2 text-xs">
                      <span className="text-muted-foreground">
                        Remaining Total ({remainingPreview} EMIs)
                      </span>
                      <span className="font-bold tabular-nums text-foreground">
                        {formatCurrency(remainingTotalPreview)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="shrink-0 border-t border-border/70 bg-card/95 px-5 py-3.5 backdrop-blur-sm sm:px-6 lg:px-7">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1">
                <SaveStatusNotice
                  isPending={isPending}
                  label={editingId ? "Updating loan..." : "Saving loan..."}
                  error={formError}
                />
              </div>
              <div className="flex shrink-0 items-center justify-end gap-2">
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
                    (loanType === "GOLD_LOAN" && !endDate) ||
                    (creditMode === "BANK" && !creditAccountId)
                  }
                >
                  {isPending
                    ? "Saving..."
                    : editingId
                      ? "Review & Update"
                      : "Save Loan"}
                </Button>
              </div>
            </div>
          </div>
        </form>
      </ModalDialog>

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
              <Button
                size="sm"
                onClick={() => {
                  resetForm();
                  setShowForm(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Add Loan / EMI
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div
          className={
            loanSection === "HISTORY"
              ? "space-y-2.5"
              : "grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3"
          }
        >
          {visibleLoans.map((loan) => {
            const linkedCard = creditCards.find(
              (c) => c.id === loan.linked_card_id
            );
            const linkedBank =
              loan.credit_mode === "BANK"
                ? debitAccounts.find((a) => a.id === loan.credit_account_id)
                : undefined;
            const logoKey = linkedCard?.logo_key || linkedBank?.logo_key;
            const logoHint = linkedCard
              ? `${linkedCard.issuer} ${linkedCard.card_name}`
              : linkedBank
                ? `${linkedBank.bank_name} ${linkedBank.account_name}`
                : loan.lender;
            const logoKind = linkedCard ? "card" : "bank";
            const pct =
              loan.tenure_months > 0
                ? (loan.paid_installments / loan.tenure_months) * 100
                : 0;
            const theme = loanTypeTheme[loan.loan_type];
            const linkedAccountChip = (
              <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-[11px] text-muted-foreground">
                {linkedBank && (
                  <BankLogo
                    logoKey={linkedBank.logo_key}
                    hint={`${linkedBank.bank_name} ${linkedBank.account_name}`}
                    kind="bank"
                    size="xs"
                    className="h-4 w-4 rounded-full"
                  />
                )}
                <span className="truncate font-medium text-foreground/85">
                  {getCreditAccountShortLabel(loan)}
                </span>
                {loan.already_spent && (
                  <span className="shrink-0 rounded-full bg-foreground/[0.07] px-1.5 py-[1px] text-[9px] font-semibold">
                    Used
                  </span>
                )}
              </span>
            );
            if (loanSection === "HISTORY") {
              return (
                <div
                  key={loan.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setDetailsLoanId(loan.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setDetailsLoanId(loan.id);
                    }
                  }}
                  className="group relative flex cursor-pointer flex-col gap-2.5 overflow-hidden rounded-[22px] border border-border/75 bg-card/75 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-500/45 hover:shadow-[0_12px_28px_-14px_rgba(16,185,129,0.35)] active:scale-[0.995] sm:flex-row sm:items-center sm:gap-3 sm:px-4"
                >
                  <div className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-emerald-500 to-teal-400 opacity-75" />
                  <div className="flex min-w-0 flex-1 items-center gap-3 pl-1">
                    <BankLogo
                      logoKey={logoKey}
                      hint={logoHint}
                      kind={logoKind}
                      size="sm"
                      className="rounded-xl ring-1 ring-white/10 transition-transform duration-200 group-hover:scale-105"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {loan.loan_name}
                        </p>
                        <Badge tone="success" className="shrink-0">
                          Closed
                        </Badge>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {loanTypeLabel[loan.loan_type]}
                        {loan.lender ? ` · ${loan.lender}` : ""}
                        {loan.loan_type !== "GOLD_LOAN"
                          ? ` · ${loan.paid_installments}/${loan.tenure_months} paid`
                          : ""}
                        {loan.closed_at
                          ? ` · ${formatDateTime(loan.closed_at, timeFormat)}`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <div
                    className="flex shrink-0 items-center justify-between gap-2 border-t border-border/50 pt-2 sm:justify-end sm:border-t-0 sm:pt-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500 sm:hidden">
                      Tap for details <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 rounded-xl"
                        disabled={isPending}
                        onClick={() => startEdit(loan)}
                        title="Edit loan"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 rounded-xl"
                        disabled={isPending}
                        onClick={() => setPendingDelete(loan)}
                        title="Delete loan"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            }
            return (
              <Card
                key={loan.id}
                className="glass group relative flex flex-col justify-between overflow-hidden rounded-[22px] border-border/75 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-500/45 hover:shadow-[0_14px_34px_-14px_rgba(0,0,0,0.55)] active:scale-[0.992]"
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

                <button
                  type="button"
                  onClick={() => setDetailsLoanId(loan.id)}
                  aria-label={`View schedule and details for ${loan.loan_name}`}
                  className="relative block w-full cursor-pointer space-y-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400/60"
                >
                  {/* Header: Logo + Name + Type + Due / Chevron */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <BankLogo
                        logoKey={logoKey}
                        hint={logoHint}
                        kind={logoKind}
                        size="sm"
                        className="rounded-xl shadow-sm ring-1 ring-white/10 transition-transform duration-200 group-hover:scale-[1.04]"
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-[15px] font-bold tracking-tight leading-snug text-foreground">
                          {loan.loan_name}
                        </h3>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none",
                              theme.chip
                            )}
                          >
                            {loanTypeLabel[loan.loan_type]}
                          </span>
                          {(loan.lender ||
                            linkedCard?.card_name ||
                            loan.interest_rate_pct > 0) && (
                            <span className="truncate text-[11px] text-muted-foreground">
                              {[
                                loan.lender || linkedCard?.card_name || "",
                                loan.interest_rate_pct > 0
                                  ? `${loan.interest_rate_pct}%`
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {loan.loan_type !== "GOLD_LOAN" && loan.next_emi_date ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-brand-500/25 bg-brand-500/10 px-2 py-0.5 text-[10px] font-semibold text-brand-400">
                          <Calendar className="h-2.5 w-2.5" />
                          {formatDate(loan.next_emi_date)}
                        </span>
                      ) : (
                        <Badge
                          tone={
                            loan.status === "CLOSED" ? "success" : "warning"
                          }
                          className="shrink-0 gap-1"
                        >
                          {loan.status === "ACTIVE" && (
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          )}
                          {loan.status}
                        </Badge>
                      )}
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-brand-400" />
                    </div>
                  </div>

                  {/* Dual Metric Box */}
                  <div className="grid grid-cols-2 gap-3 rounded-2xl border border-foreground/[0.07] bg-gradient-to-br from-foreground/[0.04] via-background/45 to-background/70 px-3 py-2.5">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {loan.remaining_installments === 1 &&
                        loan.last_emi_amount &&
                        loan.last_emi_amount > 0
                          ? "Final EMI"
                          : loan.loan_type === "GOLD_LOAN"
                            ? "Gold Principal"
                            : "Monthly EMI"}
                      </span>
                      <p className="mt-0.5 truncate text-lg font-extrabold tracking-tight tabular-nums text-foreground">
                        <CurrencyAmount
                          value={
                            loan.loan_type === "GOLD_LOAN"
                              ? loan.principal_amount
                              : getCurrentLoanEmiAmount(loan) ||
                                loan.monthly_emi
                          }
                        />
                      </p>
                    </div>
                    <div className="min-w-0 border-l border-border/60 pl-3">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {loan.loan_type === "GOLD_LOAN"
                          ? "Maturity Date"
                          : "Left to Pay"}
                      </span>
                      <p className="mt-0.5 truncate text-base font-bold tracking-tight tabular-nums text-foreground">
                        {loan.loan_type === "GOLD_LOAN" ? (
                          loan.end_date ? (
                            formatDate(loan.end_date)
                          ) : (
                            "Not set"
                          )
                        ) : (
                          <CurrencyAmount value={getLoanRemainingTotal(loan)} />
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Progress + Linked Account merged into one crisp footer section */}
                  {loan.loan_type !== "GOLD_LOAN" ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground/95 tabular-nums">
                          {loan.paid_installments}/{loan.tenure_months} EMIs
                          <span className="rounded-md bg-foreground/[0.06] px-1.5 py-[1px] text-[10px] font-semibold text-muted-foreground">
                            {Math.round(pct)}%
                          </span>
                        </span>
                        {linkedAccountChip}
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary/75 p-[1px]">
                        <div
                          className={cn(
                            "h-full rounded-full bg-gradient-to-r transition-all duration-500",
                            theme.bar
                          )}
                          style={{
                            width: `${pct > 0 ? Math.max(4, Math.min(100, pct)) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      {linkedAccountChip}
                      <span className="shrink-0 font-medium text-muted-foreground transition-colors group-hover:text-brand-400">
                        Details
                      </span>
                    </div>
                  )}
                </button>

                <div className="relative mt-3 space-y-2 border-t border-border/50 pt-2.5">
                  {loan.status === "ACTIVE" &&
                    loan.loan_type === "GOLD_LOAN" && (
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9 flex-1 rounded-xl border-emerald-500/25 bg-emerald-500/[0.06] font-semibold text-foreground hover:border-emerald-500/45 hover:bg-emerald-500/15"
                          disabled={isPending}
                          onClick={() => {
                            setGoldPaymentLoanId(loan.id);
                            setGoldPaymentAmount("");
                            setGoldPaymentSourceId(getPreferredSourceId(loan));
                            setGoldPaymentError(null);
                          }}
                        >
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />{" "}
                          Record Payment
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-9 w-9 shrink-0 rounded-xl hover:border-foreground/25"
                          disabled={isPending}
                          onClick={() => startEdit(loan)}
                          title="Edit loan"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-9 w-9 shrink-0 rounded-xl hover:border-destructive/40 hover:bg-destructive/10"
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
                            {sortedDebitAccounts.map((account) => (
                              <option
                                key={account.id}
                                value={account.id}
                                data-bank-logo={account.logo_key || ""}
                                data-bank-hint={`${account.bank_name} ${account.account_name}`}
                                data-bank-kind="bank"
                              >
                                {account.bank_name} · {account.account_name}
                                {account.last4 ? ` (••${account.last4})` : ""}
                                {account.is_primary ? " (★ Primary)" : ""}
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
                      <div className="space-y-2 rounded-xl border border-border/70 bg-background/50 p-3">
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
                          {sortedDebitAccounts.map((a) => (
                            <option
                              key={a.id}
                              value={a.id}
                              data-bank-logo={a.logo_key || ""}
                              data-bank-hint={`${a.bank_name} ${a.account_name}`}
                              data-bank-kind="bank"
                            >
                              Debit {a.account_name}
                              {a.last4 ? ` (••${a.last4})` : ""}
                              {a.is_primary ? " ★ Primary" : ""}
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
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9 flex-1 rounded-xl border-emerald-500/25 bg-emerald-500/[0.06] font-semibold text-foreground hover:border-emerald-500/45 hover:bg-emerald-500/15"
                          disabled={isPending}
                          onClick={() => {
                            setPayingLoanId(loan.id);
                            setPaySourceId(getPreferredSourceId(loan));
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
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                          Mark EMI Paid
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-9 w-9 shrink-0 rounded-xl hover:border-foreground/25"
                          disabled={isPending}
                          onClick={() => startEdit(loan)}
                          title="Edit loan"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-9 w-9 shrink-0 rounded-xl hover:border-destructive/40 hover:bg-destructive/10"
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
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {detailsLoan &&
        (() => {
          const linkedCard = creditCards.find(
            (c) => c.id === detailsLoan.linked_card_id
          );
          const linkedBank =
            detailsLoan.credit_mode === "BANK"
              ? debitAccounts.find(
                  (a) => a.id === detailsLoan.credit_account_id
                )
              : undefined;
          const pct =
            detailsLoan.tenure_months > 0
              ? (detailsLoan.paid_installments / detailsLoan.tenure_months) *
                100
              : 0;
          const effectiveDay = getEffectiveEmiDay(detailsLoan);

          return (
            <ModalDialog
              open
              onClose={() => setDetailsLoanId(null)}
              size="md"
              eyebrow={`${loanTypeLabel[detailsLoan.loan_type]}${
                detailsLoan.lender ? ` · ${detailsLoan.lender}` : ""
              }`}
              title={detailsLoan.loan_name}
              headerExtra={
                <BankLogo
                  logoKey={linkedCard?.logo_key || linkedBank?.logo_key}
                  hint={
                    linkedCard
                      ? `${linkedCard.issuer} ${linkedCard.card_name}`
                      : linkedBank
                        ? `${linkedBank.bank_name} ${linkedBank.account_name}`
                        : detailsLoan.lender
                  }
                  kind={linkedCard ? "card" : "bank"}
                  size="sm"
                />
              }
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={
                      detailsLoan.status === "CLOSED" ? "success" : "warning"
                    }
                  >
                    {detailsLoan.status}
                  </Badge>
                  {detailsLoan.interest_rate_pct > 0 && (
                    <Badge tone="neutral">
                      {detailsLoan.interest_rate_pct}% p.a.
                    </Badge>
                  )}
                  {detailsLoan.already_spent &&
                    detailsLoan.loan_type !== "GOLD_LOAN" && (
                      <Badge tone="neutral">EMI only · Already spent</Badge>
                    )}
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-border/70 bg-background/40 p-3.5 text-xs">
                  <div>
                    <span className="text-muted-foreground">
                      {detailsLoan.loan_type === "GOLD_LOAN"
                        ? "Outstanding Principal"
                        : "Monthly EMI"}
                    </span>
                    <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
                      {formatCurrency(
                        detailsLoan.loan_type === "GOLD_LOAN"
                          ? detailsLoan.principal_amount
                          : getCurrentLoanEmiAmount(detailsLoan) ||
                              detailsLoan.monthly_emi
                      )}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Left to Pay</span>
                    <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
                      {formatCurrency(
                        detailsLoan.loan_type === "GOLD_LOAN"
                          ? detailsLoan.principal_amount
                          : getLoanRemainingTotal(detailsLoan)
                      )}
                    </p>
                  </div>
                  {detailsLoan.loan_type !== "GOLD_LOAN" && (
                    <div>
                      <span className="text-muted-foreground">Principal</span>
                      <p className="mt-0.5 font-semibold tabular-nums text-foreground">
                        {detailsLoan.principal_amount === 0
                          ? detailsLoan.already_spent
                            ? "Already spent"
                            : "Not set"
                          : formatCurrency(detailsLoan.principal_amount)}
                      </p>
                    </div>
                  )}
                  {detailsLoan.loan_type !== "GOLD_LOAN" &&
                    detailsLoan.last_emi_amount !== undefined &&
                    detailsLoan.last_emi_amount > 0 && (
                      <div>
                        <span className="text-muted-foreground">
                          Final / Last EMI
                        </span>
                        <p className="mt-0.5 font-semibold tabular-nums text-foreground">
                          {formatCurrency(detailsLoan.last_emi_amount)}
                        </p>
                      </div>
                    )}
                </div>

                {detailsLoan.loan_type !== "GOLD_LOAN" && (
                  <div className="space-y-1.5 rounded-2xl border border-border/70 bg-background/40 p-3.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-foreground">
                        Installment Progress
                      </span>
                      <span className="text-muted-foreground">
                        {detailsLoan.paid_installments} /{" "}
                        {detailsLoan.tenure_months} paid (
                        {detailsLoan.remaining_installments} left)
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

                <div className="divide-y divide-border/50 rounded-2xl border border-border/70 bg-background/40 text-xs">
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                    <span className="text-muted-foreground">
                      Credit / Linked Account
                    </span>
                    <span className="text-right font-medium text-foreground">
                      {getCreditAccountLabel(detailsLoan)}
                    </span>
                  </div>
                  {linkedCard && (
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <span className="text-muted-foreground">
                        Linked Credit Card
                      </span>
                      <span className="text-right font-medium text-foreground">
                        {linkedCard.card_name}
                        {linkedCard.last4 ? ` (••${linkedCard.last4})` : ""}
                      </span>
                    </div>
                  )}
                  {detailsLoan.loan_type !== "GOLD_LOAN" &&
                    effectiveDay > 0 && (
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                        <span className="text-muted-foreground">
                          EMI Schedule
                        </span>
                        <span className="text-right font-medium text-foreground">
                          {formatOrdinalDay(effectiveDay)} of every month
                        </span>
                      </div>
                    )}
                  {detailsLoan.loan_type !== "GOLD_LOAN" &&
                    detailsLoan.next_emi_date && (
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                        <span className="text-muted-foreground">
                          Next EMI Date
                        </span>
                        <span className="text-right font-medium text-foreground">
                          {formatDate(detailsLoan.next_emi_date)}
                        </span>
                      </div>
                    )}
                  {detailsLoan.end_date && (
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <span className="text-muted-foreground">
                        {detailsLoan.loan_type === "GOLD_LOAN"
                          ? "Maturity Date"
                          : "End Date"}
                      </span>
                      <span className="text-right font-medium text-foreground">
                        {formatDate(detailsLoan.end_date)}
                      </span>
                    </div>
                  )}
                  {detailsLoan.status === "CLOSED" && detailsLoan.closed_at && (
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <span className="text-muted-foreground">Closed At</span>
                      <span className="text-right font-medium text-foreground">
                        {formatDateTime(detailsLoan.closed_at, timeFormat)}
                      </span>
                    </div>
                  )}
                  {detailsLoan.notes && (
                    <div className="px-3.5 py-2.5">
                      <span className="block text-muted-foreground">Notes</span>
                      <p className="mt-1 leading-relaxed text-foreground">
                        {detailsLoan.notes}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3.5">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isPending}
                      onClick={() => startEdit(detailsLoan)}
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isPending}
                      onClick={() => {
                        setPendingDelete(detailsLoan);
                        setDetailsLoanId(null);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" /> Delete
                    </Button>
                  </div>
                  {detailsLoan.status === "ACTIVE" ? (
                    <Button
                      size="sm"
                      disabled={isPending}
                      onClick={() => {
                        const target = detailsLoan;
                        setDetailsLoanId(null);
                        if (target.loan_type === "GOLD_LOAN") {
                          setGoldPaymentLoanId(target.id);
                          setGoldPaymentAmount("");
                          setGoldPaymentSourceId(getPreferredSourceId(target));
                          setGoldPaymentError(null);
                        } else {
                          setPayingLoanId(target.id);
                          setPaySourceId(getPreferredSourceId(target));
                          setPayCount("1");
                          setPayAmount(
                            String(
                              getCurrentLoanEmiAmount(target) ||
                                target.monthly_emi
                            )
                          );
                          setUpdateMonthlyEmi(false);
                        }
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {detailsLoan.loan_type === "GOLD_LOAN"
                        ? "Record Payment"
                        : "Pay EMI"}
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDetailsLoanId(null)}
                    >
                      Close
                    </Button>
                  )}
                </div>
              </div>
            </ModalDialog>
          );
        })()}

      {editingId && pendingEditPayload && (
        <ConfirmDialog
          open
          tone="brand"
          title={`Confirm changes to "${pendingEditPayload.loan_name}"?`}
          description={`Update this ${loanTypeLabel[pendingEditPayload.loan_type]} (${formatCurrency(
            pendingEditPayload.loan_type === "GOLD_LOAN"
              ? pendingEditPayload.principal_amount
              : pendingEditPayload.monthly_emi
          )}${
            pendingEditPayload.loan_type !== "GOLD_LOAN"
              ? ` · ${pendingEditPayload.paid_installments}/${pendingEditPayload.tenure_months} paid`
              : ""
          })?`}
          confirmLabel="Confirm Update"
          pendingLabel="Updating..."
          isPending={isPending}
          onCancel={() => setPendingEditPayload(null)}
          onConfirm={() => {
            const targetId = editingId;
            const payloadToSave = pendingEditPayload;
            startTransition(async () => {
              try {
                await updateLoanEmiAction(targetId, payloadToSave);
                resetForm();
              } catch (err) {
                setPendingEditPayload(null);
                setFormError(
                  getActionErrorMessage(err, "Failed to update loan.")
                );
              }
            });
          }}
        />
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
