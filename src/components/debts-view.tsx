"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Check,
  CheckCircle2,
  Handshake,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  addDebtAction,
  addDebtPersonAction,
  deleteDebtPersonAction,
  deleteRecordAction,
  settleDebtAction,
  updateDebtAction,
  updateDebtPersonAction,
} from "@/app/actions/finance";
import {
  getPrimaryCreditCard,
  getPrimaryDebitAccount,
} from "@/lib/finance-logic";
import {
  formatRentPlatformLabel,
  RENT_PLATFORM_PRESETS,
} from "@/lib/rent-platforms";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  todayISO,
} from "@/lib/utils";
import type {
  CreditCard,
  DebitAccount,
  DebtPerson,
  DebtRecord,
  DebtSettlementMode,
  DebtSourceMode,
} from "@/types/finance";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { DatePicker } from "./ui/date-picker";
import { ModalDialog } from "./ui/modal-dialog";
import { PageHero, useCommonActions } from "./ui/page-hero";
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
import { RentPlatformLogo } from "./ui/rent-platform-logo";
import {
  getActionErrorMessage,
  isOfflineNow,
  SaveStatusNotice,
} from "./ui/save-status";
import { useTimeFormat } from "./ui/time-format-store";

const SETTLEMENT_MODE_OPTIONS: Array<{
  id: DebtSettlementMode;
  label: string;
}> = [
  { id: "UPI", label: "UPI" },
  { id: "BANK_TRANSFER", label: "Bank Transfer" },
  { id: "CASH", label: "Cash" },
  { id: "CREDIT_CARD", label: "Credit Card" },
  { id: "NONE", label: "Record Only" },
];

const SOURCE_MODE_OPTIONS: Array<{
  id: DebtSourceMode;
  label: string;
  hint: string;
}> = [
  { id: "BANK", label: "Bank / UPI", hint: "Debit or UPI via bank" },
  { id: "CASH", label: "Cash", hint: "Cash in hand" },
  { id: "CREDIT_CARD", label: "Credit Card", hint: "Card + fees/tool" },
  { id: "NONE", label: "Record Only", hint: "No account change" },
];

function getSettlementModeLabel(mode?: string): string {
  switch (mode) {
    case "UPI":
      return "UPI";
    case "BANK_TRANSFER":
      return "Bank Transfer";
    case "CASH":
      return "Cash";
    case "CREDIT_CARD":
      return "Credit Card";
    case "NONE":
      return "Record Only";
    default:
      return "Not recorded";
  }
}

function getSourceModeLabel(mode?: string): string {
  switch (mode) {
    case "BANK":
      return "Bank / UPI";
    case "CASH":
      return "Cash";
    case "CREDIT_CARD":
      return "Credit Card";
    default:
      return "Record Only";
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function DebtsView({
  debts,
  people,
  creditCards,
  debitAccounts,
}: {
  debts: DebtRecord[];
  people: DebtPerson[];
  creditCards: CreditCard[];
  debitAccounts: DebitAccount[];
}) {
  const sortedDebitAccounts = useMemo(
    () =>
      [...debitAccounts].sort(
        (a, b) => Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary))
      ),
    [debitAccounts]
  );
  const sortedCreditCards = useMemo(
    () =>
      [...creditCards].sort(
        (a, b) => Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary))
      ),
    [creditCards]
  );

  const primaryDebitId =
    getPrimaryDebitAccount(debitAccounts)?.id ||
    sortedDebitAccounts[0]?.id ||
    "";
  const primaryCardId =
    getPrimaryCreditCard(creditCards)?.id || sortedCreditCards[0]?.id || "";

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [detailsDebtId, setDetailsDebtId] = useState<string | null>(null);
  const [detailsPersonKey, setDetailsPersonKey] = useState<string | null>(null);
  const [settlingDebtId, setSettlingDebtId] = useState<string | null>(null);
  const [pendingEditPayload, setPendingEditPayload] = useState<{
    person_id: string;
    person_name: string;
    direction: "LENT" | "BORROWED";
    total_amount: number;
    settled_amount: number;
    due_date: string;
    notes: string;
    source_mode: DebtSourceMode;
    source_account_id: string;
    payment_tool: string;
    fee_amount: number;
    gst_amount: number;
    affect_balance_on_create: boolean;
  } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DebtRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [timeFormat] = useTimeFormat();
  const [debtSection, setDebtSection] = useState<
    "ACTIVE" | "HISTORY" | "PEOPLE"
  >("ACTIVE");
  const [personFilterKey, setPersonFilterKey] = useState("");

  // Add/Edit Debt state
  const [personId, setPersonId] = useState("");
  const [personName, setPersonName] = useState("");
  const [direction, setDirection] = useState<"LENT" | "BORROWED">("LENT");
  const [totalAmount, setTotalAmount] = useState("");
  const [settledAmount, setSettledAmount] = useState("0");
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [sourceMode, setSourceMode] = useState<DebtSourceMode>(
    primaryDebitId ? "BANK" : "NONE"
  );
  const [sourceAccountId, setSourceAccountId] = useState(primaryDebitId);
  const [paymentTool, setPaymentTool] = useState("");
  const [feeAmount, setFeeAmount] = useState("");
  const [gstAmount, setGstAmount] = useState("");
  const [affectBalanceOnCreate, setAffectBalanceOnCreate] = useState(true);

  // Quick add person inside Debt form
  const [addingPersonInline, setAddingPersonInline] = useState(false);
  const [quickPersonName, setQuickPersonName] = useState("");
  const [quickPersonPhone, setQuickPersonPhone] = useState("");
  const [quickPersonDetails, setQuickPersonDetails] = useState("");
  const [quickPersonError, setQuickPersonError] = useState<string | null>(null);

  // History filter
  const [historyFilter, setHistoryFilter] = useState<
    "ALL" | "ACTIVE" | "SETTLED"
  >("ALL");

  // Settlement modal state
  const [settleAmt, setSettleAmt] = useState("");
  const [settleMode, setSettleMode] = useState<DebtSettlementMode>(
    primaryDebitId ? "UPI" : "CASH"
  );
  const [settleAccountId, setSettleAccountId] = useState(primaryDebitId);
  const [settleTool, setSettleTool] = useState("");
  const [settleDate, setSettleDate] = useState(todayISO());
  const [settleNotes, setSettleNotes] = useState("");
  const [settleError, setSettleError] = useState<string | null>(null);

  // Person Master tab & modal state
  const [personSearch, setPersonSearch] = useState("");
  const [showPersonModal, setShowPersonModal] = useState(false);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [pmName, setPmName] = useState("");
  const [pmPhone, setPmPhone] = useState("");
  const [pmNotes, setPmNotes] = useState("");
  const [pmError, setPmError] = useState<string | null>(null);
  const [pendingDeletePerson, setPendingDeletePerson] =
    useState<DebtPerson | null>(null);

  const peopleById = useMemo(
    () => new Map(people.map((p) => [p.id, p])),
    [people]
  );
  const peopleByLowerName = useMemo(
    () => new Map(people.map((p) => [p.name.trim().toLowerCase(), p])),
    [people]
  );

  const resolvePersonMeta = (debt: DebtRecord): DebtPerson | undefined =>
    (debt.person_id ? peopleById.get(debt.person_id) : undefined) ??
    peopleByLowerName.get(debt.person_name.trim().toLowerCase());

  const totalLent = debts
    .filter((d) => d.direction === "LENT" && d.status !== "SETTLED")
    .reduce((s, d) => s + d.remaining_amount, 0);
  const totalBorrowed = debts
    .filter((d) => d.direction === "BORROWED" && d.status !== "SETTLED")
    .reduce((s, d) => s + d.remaining_amount, 0);

  const matchesFilter = (debt: DebtRecord) => {
    if (!personFilterKey) return true;
    const key = personFilterKey.toLowerCase();
    return (
      debt.person_id === personFilterKey ||
      debt.person_name.trim().toLowerCase() === key
    );
  };

  const activeDebts = debts.filter(
    (debt) => debt.status !== "SETTLED" && matchesFilter(debt)
  );
  const allHistoryDebts = debts.filter((debt) => matchesFilter(debt));

  const historyPersonGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        person?: DebtPerson;
        name: string;
        items: DebtRecord[];
        activeCount: number;
        settledCount: number;
        lentRemaining: number;
        borrowedRemaining: number;
        totalSettled: number;
      }
    >();

    for (const d of debts) {
      if (personFilterKey) {
        const filterKey = personFilterKey.toLowerCase();
        const matches =
          d.person_id === personFilterKey ||
          d.person_name.trim().toLowerCase() === filterKey;
        if (!matches) continue;
      }
      if (historyFilter === "ACTIVE" && d.status === "SETTLED") continue;
      if (historyFilter === "SETTLED" && d.status !== "SETTLED") continue;

      const meta =
        (d.person_id ? peopleById.get(d.person_id) : undefined) ??
        peopleByLowerName.get(d.person_name.trim().toLowerCase());
      const key = meta?.id ?? d.person_name.trim().toLowerCase();
      const group = groups.get(key) ?? {
        key,
        person: meta,
        name: meta?.name ?? d.person_name,
        items: [],
        activeCount: 0,
        settledCount: 0,
        lentRemaining: 0,
        borrowedRemaining: 0,
        totalSettled: 0,
      };
      group.items.push(d);
      if (d.status === "SETTLED") {
        group.settledCount += 1;
      } else {
        group.activeCount += 1;
      }
      group.totalSettled += d.settled_amount;
      if (d.direction === "LENT") {
        group.lentRemaining += d.remaining_amount;
      } else {
        group.borrowedRemaining += d.remaining_amount;
      }
      groups.set(key, group);
    }

    return Array.from(groups.values())
      .map((g) => ({
        ...g,
        items: [...g.items].sort((a, b) => {
          const aOpen = a.status !== "SETTLED" ? 0 : 1;
          const bOpen = b.status !== "SETTLED" ? 0 : 1;
          if (aOpen !== bOpen) return aOpen - bOpen;
          return (b.updated_at || "").localeCompare(a.updated_at || "");
        }),
      }))
      .sort(
        (a, b) => b.activeCount - a.activeCount || a.name.localeCompare(b.name)
      );
  }, [debts, personFilterKey, historyFilter, peopleById, peopleByLowerName]);

  const selectedHistoryGroup = detailsPersonKey
    ? (historyPersonGroups.find((g) => g.key === detailsPersonKey) ?? null)
    : null;

  const detailsDebt = detailsDebtId
    ? (debts.find((d) => d.id === detailsDebtId) ?? null)
    : null;
  const settlingDebt = settlingDebtId
    ? (debts.find((d) => d.id === settlingDebtId) ?? null)
    : null;

  const personSummaries = useMemo(() => {
    const statsMap = new Map<
      string,
      {
        lentTotal: number;
        lentRemaining: number;
        borrowedTotal: number;
        borrowedRemaining: number;
        settledTotal: number;
        count: number;
      }
    >();

    const keyForDebt = (d: DebtRecord) =>
      d.person_id && peopleById.has(d.person_id)
        ? d.person_id
        : d.person_name.trim().toLowerCase();

    for (const d of debts) {
      const k = keyForDebt(d);
      const cur = statsMap.get(k) ?? {
        lentTotal: 0,
        lentRemaining: 0,
        borrowedTotal: 0,
        borrowedRemaining: 0,
        settledTotal: 0,
        count: 0,
      };
      cur.count += 1;
      cur.settledTotal += d.settled_amount;
      if (d.direction === "LENT") {
        cur.lentTotal += d.total_amount;
        cur.lentRemaining += d.remaining_amount;
      } else {
        cur.borrowedTotal += d.total_amount;
        cur.borrowedRemaining += d.remaining_amount;
      }
      statsMap.set(k, cur);
    }

    const q = personSearch.trim().toLowerCase();
    return people
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.notes.toLowerCase().includes(q) ||
          p.relation.toLowerCase().includes(q) ||
          p.phone.toLowerCase().includes(q)
      )
      .map((p) => {
        const s = statsMap.get(p.id) ??
          statsMap.get(p.name.trim().toLowerCase()) ?? {
            lentTotal: 0,
            lentRemaining: 0,
            borrowedTotal: 0,
            borrowedRemaining: 0,
            settledTotal: 0,
            count: 0,
          };
        return {
          person: p,
          ...s,
          netRemaining: s.lentRemaining - s.borrowedRemaining,
        };
      });
  }, [debts, people, peopleById, personSearch]);

  const common = useCommonActions();

  const totalChargePreview = useMemo(() => {
    const base = Math.max(0, Number(totalAmount) || 0);
    if (sourceMode !== "CREDIT_CARD") return base;
    const fee = Math.max(0, Number(feeAmount) || 0);
    const gst = Math.max(0, Number(gstAmount) || 0);
    return base + fee + gst;
  }, [totalAmount, sourceMode, feeAmount, gstAmount]);

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setPersonId(people[0]?.id ?? "");
    setPersonName(people[0]?.name ?? "");
    setDirection("LENT");
    setTotalAmount("");
    setSettledAmount("0");
    setDueDate("");
    setNotes("");
    const defaultSrc: DebtSourceMode = primaryDebitId ? "BANK" : "NONE";
    setSourceMode(defaultSrc);
    setSourceAccountId(primaryDebitId);
    setPaymentTool("");
    setFeeAmount("");
    setGstAmount("");
    setAffectBalanceOnCreate(defaultSrc !== "NONE");
    setAddingPersonInline(false);
    setQuickPersonName("");
    setQuickPersonPhone("");
    setQuickPersonDetails("");
    setQuickPersonError(null);
    setPendingEditPayload(null);
    setFormError(null);
  };

  const startEdit = (debt: DebtRecord) => {
    const matched = resolvePersonMeta(debt);
    const mode: DebtSourceMode =
      debt.source_mode === "BANK" ||
      debt.source_mode === "CASH" ||
      debt.source_mode === "CREDIT_CARD"
        ? debt.source_mode
        : "NONE";
    setEditingId(debt.id);
    setPersonId(matched?.id ?? debt.person_id ?? "");
    setPersonName(matched?.name ?? debt.person_name);
    setDirection(debt.direction);
    setTotalAmount(String(debt.total_amount));
    setSettledAmount(String(debt.settled_amount));
    setDueDate(debt.due_date);
    setNotes(debt.notes);
    setSourceMode(mode);
    setSourceAccountId(
      mode === "CREDIT_CARD"
        ? debt.source_account_id || primaryCardId
        : mode === "BANK"
          ? debt.source_account_id || primaryDebitId
          : ""
    );
    setPaymentTool(debt.payment_tool ?? "");
    setFeeAmount(debt.fee_amount ? String(debt.fee_amount) : "");
    setGstAmount(debt.gst_amount ? String(debt.gst_amount) : "");
    setAffectBalanceOnCreate(false);
    setAddingPersonInline(false);
    setFormError(null);
    setDetailsDebtId(null);
    setShowForm(true);
  };

  const openSettlementModal = (debt: DebtRecord) => {
    setDetailsDebtId(null);
    setSettlingDebtId(debt.id);
    setSettleAmt(String(debt.remaining_amount));
    const defaultMode: DebtSettlementMode = primaryDebitId ? "UPI" : "CASH";
    setSettleMode(defaultMode);
    setSettleAccountId(
      debt.source_mode === "BANK" && debt.source_account_id
        ? debt.source_account_id
        : primaryDebitId
    );
    setSettleTool(debt.payment_tool || "");
    setSettleDate(todayISO());
    setSettleNotes("");
    setSettleError(null);
  };

  const handleQuickAddPerson = () => {
    const trimmed = quickPersonName.trim();
    if (!trimmed || isPending) return;
    if (isOfflineNow()) {
      setQuickPersonError("Internet connection required to add a person.");
      return;
    }
    setQuickPersonError(null);
    startTransition(async () => {
      try {
        const res = await addDebtPersonAction({
          name: trimmed,
          phone: quickPersonPhone.trim(),
          notes: quickPersonDetails.trim(),
        });
        setPersonId(res.person.id);
        setPersonName(res.person.name);
        setQuickPersonName("");
        setQuickPersonPhone("");
        setQuickPersonDetails("");
        setAddingPersonInline(false);
      } catch (err) {
        setQuickPersonError(
          getActionErrorMessage(err, "Could not add person.")
        );
      }
    });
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
    if (!personName.trim()) {
      setFormError("Please select or add a person from Person Master.");
      return;
    }
    if (
      (sourceMode === "BANK" || sourceMode === "CREDIT_CARD") &&
      !sourceAccountId
    ) {
      setFormError(
        sourceMode === "CREDIT_CARD"
          ? "Select the credit card used."
          : "Select the bank account used."
      );
      return;
    }
    setFormError(null);

    const payload = {
      person_id: personId,
      person_name: personName.trim(),
      direction,
      total_amount: Number(totalAmount),
      settled_amount: Number(settledAmount) || 0,
      due_date: dueDate,
      notes: notes.trim(),
      source_mode: sourceMode,
      source_account_id:
        sourceMode === "BANK" || sourceMode === "CREDIT_CARD"
          ? sourceAccountId
          : "",
      payment_tool: sourceMode === "NONE" ? "" : paymentTool,
      fee_amount:
        sourceMode === "CREDIT_CARD" ? Math.max(0, Number(feeAmount) || 0) : 0,
      gst_amount:
        sourceMode === "CREDIT_CARD" ? Math.max(0, Number(gstAmount) || 0) : 0,
      affect_balance_on_create:
        !editingId && sourceMode !== "NONE" ? affectBalanceOnCreate : false,
    };

    if (editingId) {
      setPendingEditPayload(payload);
      return;
    }

    startTransition(async () => {
      try {
        await addDebtAction(payload);
        resetForm();
      } catch (err) {
        setFormError(getActionErrorMessage(err, "Failed to save debt record."));
      }
    });
  };

  const handleSettleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settlingDebt || isPending) return;
    if (isOfflineNow()) {
      setSettleError(
        "You appear to be offline. Reconnect to the internet and try again."
      );
      return;
    }
    const amt = Number(settleAmt) || settlingDebt.remaining_amount;
    if (amt <= 0) {
      setSettleError("Enter a valid positive settlement amount.");
      return;
    }
    if (
      (settleMode === "UPI" ||
        settleMode === "BANK_TRANSFER" ||
        settleMode === "CREDIT_CARD") &&
      !settleAccountId
    ) {
      setSettleError(
        settleMode === "CREDIT_CARD"
          ? "Select a credit card."
          : "Select a bank account."
      );
      return;
    }
    setSettleError(null);

    startTransition(async () => {
      try {
        await settleDebtAction(
          settlingDebt.id,
          amt,
          settleMode === "CASH"
            ? "CASH"
            : settleMode === "NONE"
              ? ""
              : settleAccountId,
          {
            payment_mode: settleMode,
            payment_tool: settleMode === "NONE" ? "" : settleTool,
            settled_date: settleDate,
            notes: settleNotes.trim(),
          }
        );
        setSettlingDebtId(null);
      } catch (err) {
        setSettleError(
          getActionErrorMessage(err, "Failed to record settlement.")
        );
      }
    });
  };

  const openPersonModal = (person?: DebtPerson) => {
    if (person) {
      setEditingPersonId(person.id);
      setPmName(person.name);
      setPmPhone(person.phone);
      setPmNotes(person.notes || person.relation);
    } else {
      setEditingPersonId(null);
      setPmName("");
      setPmPhone("");
      setPmNotes("");
    }
    setPmError(null);
    setShowPersonModal(true);
  };

  const handlePersonSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pmName.trim() || isPending) return;
    if (isOfflineNow()) {
      setPmError("Internet connection required.");
      return;
    }
    setPmError(null);
    startTransition(async () => {
      try {
        if (editingPersonId) {
          await updateDebtPersonAction(editingPersonId, {
            name: pmName.trim(),
            relation: "",
            phone: pmPhone.trim(),
            notes: pmNotes.trim(),
          });
        } else {
          await addDebtPersonAction({
            name: pmName.trim(),
            relation: "",
            phone: pmPhone.trim(),
            notes: pmNotes.trim(),
          });
        }
        setShowPersonModal(false);
      } catch (err) {
        setPmError(getActionErrorMessage(err, "Failed to save person."));
      }
    });
  };

  const activeFilterLabel = personFilterKey
    ? (peopleById.get(personFilterKey)?.name ??
      peopleByLowerName.get(personFilterKey)?.name ??
      personFilterKey)
    : "";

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
              resetForm();
              setShowForm(true);
            },
          },
          common.income,
          common.expense,
          common.more,
        ]}
      />

      {/* Add / Edit Personal Debt Modal */}
      <ModalDialog
        open={showForm}
        onClose={() => {
          if (!isPending && !pendingEditPayload) resetForm();
        }}
        disabled={isPending || Boolean(pendingEditPayload)}
        size="lg"
        eyebrow={editingId ? "Update Record" : "Personal Debt"}
        title={editingId ? "Edit Debt / IOU" : "New Debt / IOU"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Direction Selector */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setDirection("LENT")}
              className={`rounded-2xl border p-3 text-left transition-all ${
                direction === "LENT"
                  ? "border-emerald-500/70 bg-emerald-500/12 shadow-sm"
                  : "border-border/70 bg-background/40 hover:bg-accent/40"
              }`}
            >
              <p className="text-xs font-bold text-foreground sm:text-sm">
                Lent (Owed to you)
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                You gave money from Bank, Cash, or Card
              </p>
            </button>
            <button
              type="button"
              onClick={() => {
                setDirection("BORROWED");
                if (sourceMode === "CREDIT_CARD") {
                  setSourceMode(primaryDebitId ? "BANK" : "CASH");
                  setSourceAccountId(primaryDebitId);
                  setFeeAmount("");
                  setGstAmount("");
                }
              }}
              className={`rounded-2xl border p-3 text-left transition-all ${
                direction === "BORROWED"
                  ? "border-brand-500/75 bg-brand-500/12 shadow-sm"
                  : "border-border/70 bg-background/40 hover:bg-accent/40"
              }`}
            >
              <p className="text-xs font-bold text-foreground sm:text-sm">
                Borrowed (You owe)
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                You received funds you will pay back
              </p>
            </button>
          </div>

          {/* Person Master Selector + Quick Add */}
          <div className="space-y-2.5 rounded-2xl border border-border/70 bg-background/35 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel className="mb-0">Person (Person Master)</FieldLabel>
              <button
                type="button"
                onClick={() => {
                  setAddingPersonInline((v) => !v);
                  setQuickPersonError(null);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-secondary/60 px-2.5 py-1 text-[11px] font-semibold text-brand-400 transition-colors hover:bg-accent"
              >
                <UserPlus className="h-3 w-3" />
                <span>{addingPersonInline ? "Cancel" : "Add Person"}</span>
              </button>
            </div>

            {addingPersonInline && (
              <div className="space-y-2 rounded-xl border border-brand-500/30 bg-brand-500/5 p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Input
                    placeholder="Person name *"
                    value={quickPersonName}
                    onChange={(e) => setQuickPersonName(e.target.value)}
                    maxLength={80}
                  />
                  <Input
                    type="tel"
                    placeholder="Mobile number (optional)"
                    value={quickPersonPhone}
                    onChange={(e) => setQuickPersonPhone(e.target.value)}
                    maxLength={30}
                  />
                  <div className="flex gap-1.5">
                    <Input
                      placeholder="Details (optional)"
                      value={quickPersonDetails}
                      onChange={(e) => setQuickPersonDetails(e.target.value)}
                      maxLength={120}
                    />
                    <Button
                      type="button"
                      size="icon"
                      disabled={isPending || !quickPersonName.trim()}
                      onClick={handleQuickAddPerson}
                      title="Save to People Master"
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                {quickPersonError && (
                  <p className="text-xs text-destructive">{quickPersonError}</p>
                )}
              </div>
            )}

            {people.length > 0 ? (
              <Select
                value={personId}
                onChange={(e) => {
                  const chosenId = e.target.value;
                  setPersonId(chosenId);
                  const found = people.find((p) => p.id === chosenId);
                  if (found) setPersonName(found.name);
                  setFormError(null);
                }}
                required={!personName.trim()}
              >
                <option value="">Select person from People Master</option>
                {people.map((p) => {
                  const detail = p.notes || p.relation;
                  return (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.phone ? ` · ${p.phone}` : ""}
                      {detail ? ` (${detail})` : ""}
                    </option>
                  );
                })}
              </Select>
            ) : (
              <Input
                placeholder="Enter person or contact name (auto-adds to Person Master)"
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                required
              />
            )}
          </div>

          {/* Core Amount & Dates */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <FieldLabel>
                {direction === "LENT"
                  ? "Lent Amount (Principal)"
                  : "Total Amount"}
              </FieldLabel>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                required
              />
            </div>
            {editingId && (
              <div>
                <FieldLabel>Already Settled</FieldLabel>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={settledAmount}
                  onChange={(e) => setSettledAmount(e.target.value)}
                />
              </div>
            )}
            <div>
              <FieldLabel>Due Date (Optional)</FieldLabel>
              <DatePicker
                value={dueDate}
                onChange={setDueDate}
                placeholder="No Due Date"
                allowClear
              />
            </div>
            <div
              className={
                editingId
                  ? "sm:col-span-2 lg:col-span-3"
                  : "sm:col-span-2 lg:col-span-1"
              }
            >
              <FieldLabel>Notes</FieldLabel>
              <Input
                placeholder="Optional memo"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          {/* Source Account / Card / Fees / Tool */}
          <div className="space-y-3 rounded-2xl border border-border/70 bg-background/35 p-3.5">
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {direction === "LENT"
                  ? "Lent From (Account / Card / Tool)"
                  : "Received Into (Account / Cash)"}
              </span>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {direction === "LENT"
                  ? "Choose whether you lent from Bank/UPI, Cash, or a Credit Card with fees."
                  : "Optionally track where borrowed cash was received."}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SOURCE_MODE_OPTIONS.filter(
                (opt) => direction === "LENT" || opt.id !== "CREDIT_CARD"
              ).map((opt) => {
                const active = sourceMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSourceMode(opt.id);
                      if (opt.id === "BANK") {
                        setSourceAccountId(primaryDebitId);
                        setFeeAmount("");
                        setGstAmount("");
                        if (!editingId) setAffectBalanceOnCreate(true);
                      } else if (opt.id === "CREDIT_CARD") {
                        setSourceAccountId(primaryCardId);
                        if (!paymentTool) setPaymentTool("cred");
                        if (!editingId) setAffectBalanceOnCreate(true);
                      } else if (opt.id === "CASH") {
                        setSourceAccountId("");
                        setPaymentTool("");
                        setFeeAmount("");
                        setGstAmount("");
                        if (!editingId) setAffectBalanceOnCreate(true);
                      } else {
                        setSourceAccountId("");
                        setPaymentTool("");
                        setFeeAmount("");
                        setGstAmount("");
                        setAffectBalanceOnCreate(false);
                      }
                      setFormError(null);
                    }}
                    className={`rounded-xl border px-3 py-2 text-left transition-all ${
                      active
                        ? "border-brand-500/80 bg-brand-500/12 shadow-sm"
                        : "border-border/70 bg-background/50 hover:bg-accent/40"
                    }`}
                  >
                    <p className="text-xs font-semibold text-foreground">
                      {opt.label}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                      {opt.hint}
                    </p>
                  </button>
                );
              })}
            </div>

            {sourceMode === "BANK" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel>Bank Account</FieldLabel>
                  <Select
                    value={sourceAccountId}
                    onChange={(e) => setSourceAccountId(e.target.value)}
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
                </div>
                <div>
                  <FieldLabel>UPI / Transfer Tool (Optional)</FieldLabel>
                  <Select
                    value={paymentTool}
                    onChange={(e) => setPaymentTool(e.target.value)}
                  >
                    <option value="">Direct Bank / NEFT / IMPS</option>
                    {RENT_PLATFORM_PRESETS.map((plat) => (
                      <option
                        key={plat.id}
                        value={plat.id}
                        data-platform-logo={plat.id}
                      >
                        {plat.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            )}

            {sourceMode === "CREDIT_CARD" && (
              <div className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel>Credit Card Used</FieldLabel>
                    <Select
                      value={sourceAccountId}
                      onChange={(e) => setSourceAccountId(e.target.value)}
                      required
                    >
                      <option value="">Select credit card</option>
                      {sortedCreditCards.map((card) => (
                        <option
                          key={card.id}
                          value={card.id}
                          data-bank-logo={card.logo_key || ""}
                          data-bank-hint={`${card.issuer} ${card.card_name}`}
                          data-bank-kind="card"
                        >
                          {card.card_name}
                          {card.last4 ? ` (••${card.last4})` : ""}
                          {card.is_primary ? " (★ Primary)" : ""}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <FieldLabel>Tool / App Used (CRED, CheQ, etc.)</FieldLabel>
                    <Select
                      value={paymentTool}
                      onChange={(e) => setPaymentTool(e.target.value)}
                    >
                      <option value="">Select payment tool</option>
                      {RENT_PLATFORM_PRESETS.map((plat) => (
                        <option
                          key={plat.id}
                          value={plat.id}
                          data-platform-logo={plat.id}
                        >
                          {plat.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <FieldLabel>Platform / Convenience Fee (₹)</FieldLabel>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      value={feeAmount}
                      onChange={(e) => setFeeAmount(e.target.value)}
                    />
                  </div>
                  <div>
                    <FieldLabel>GST / Bank Surcharge (₹)</FieldLabel>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      value={gstAmount}
                      onChange={(e) => setGstAmount(e.target.value)}
                    />
                  </div>
                </div>
                {Number(totalAmount) > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-background/60 px-3 py-2 text-xs">
                    <span className="text-muted-foreground">
                      Total card spend (incl. fees &amp; charges)
                    </span>
                    <strong className="tabular-nums text-foreground">
                      {formatCurrency(totalChargePreview)}
                    </strong>
                  </div>
                )}
              </div>
            )}

            {!editingId && sourceMode !== "NONE" && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border/60 bg-background/50 px-3 py-2 text-xs">
                <input
                  type="checkbox"
                  checked={affectBalanceOnCreate}
                  onChange={(e) => setAffectBalanceOnCreate(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-brand-500"
                />
                <span className="text-muted-foreground">
                  <strong className="font-semibold text-foreground">
                    {direction === "LENT"
                      ? `Debit ${
                          totalChargePreview > 0
                            ? formatCurrency(totalChargePreview)
                            : "amount"
                        } from selected ${
                          sourceMode === "CREDIT_CARD"
                            ? "credit card"
                            : sourceMode === "CASH"
                              ? "Cash"
                              : "bank account"
                        } & log transaction`
                      : `Credit ${
                          Number(totalAmount) > 0
                            ? formatCurrency(Number(totalAmount))
                            : "amount"
                        } to ${
                          sourceMode === "CASH"
                            ? "Cash"
                            : "selected bank account"
                        } & log transaction`}
                  </strong>
                  <span className="block text-[11px]">
                    Uncheck if this is an older entry already reflected in your
                    balances.
                  </span>
                </span>
              </label>
            )}
          </div>

          <SaveStatusNotice
            isPending={isPending}
            label={
              editingId ? "Updating debt record..." : "Saving debt record..."
            }
            error={formError}
          />
          <div className="flex justify-end gap-2 border-t border-border/60 pt-3">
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
      </ModalDialog>

      {/* Settlement Modal */}
      <ModalDialog
        open={Boolean(settlingDebt)}
        onClose={() => {
          if (!isPending) setSettlingDebtId(null);
        }}
        disabled={isPending}
        size="md"
        eyebrow={
          settlingDebt?.direction === "LENT"
            ? "Receiving Repayment"
            : "Repaying Debt"
        }
        title={
          settlingDebt
            ? `Settle with ${settlingDebt.person_name}`
            : "Record Settlement"
        }
      >
        {settlingDebt && (
          <form onSubmit={handleSettleSubmit} className="space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-border/60 bg-background/50 px-3.5 py-2.5 text-xs">
              <span className="text-muted-foreground">Remaining Balance</span>
              <span className="text-base font-bold tabular-nums text-foreground">
                {formatCurrency(settlingDebt.remaining_amount)}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <FieldLabel className="mb-0">Settlement Amount</FieldLabel>
                  <button
                    type="button"
                    onClick={() =>
                      setSettleAmt(String(settlingDebt.remaining_amount))
                    }
                    className="text-[11px] font-semibold text-brand-400 hover:underline"
                  >
                    Full ({formatCurrency(settlingDebt.remaining_amount)})
                  </button>
                </div>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={settleAmt}
                  onChange={(e) => setSettleAmt(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>Cleared Date</FieldLabel>
                <DatePicker
                  value={settleDate}
                  onChange={setSettleDate}
                  required
                />
              </div>
            </div>

            <div className="space-y-2.5 rounded-2xl border border-border/70 bg-background/35 p-3.5">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                How was it cleared? (Bank, UPI, Cash, Card)
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {SETTLEMENT_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSettleMode(opt.id);
                      if (opt.id === "UPI" || opt.id === "BANK_TRANSFER") {
                        setSettleAccountId(primaryDebitId);
                      } else if (opt.id === "CREDIT_CARD") {
                        setSettleAccountId(primaryCardId);
                      } else {
                        setSettleAccountId("");
                      }
                      setSettleError(null);
                    }}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition-all ${
                      settleMode === opt.id
                        ? "btn-red border-transparent"
                        : "border-border/70 bg-background/50 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {(settleMode === "UPI" || settleMode === "BANK_TRANSFER") && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel>
                      {settlingDebt.direction === "LENT"
                        ? "Credit Bank Account"
                        : "Debit Bank Account"}
                    </FieldLabel>
                    <Select
                      value={settleAccountId}
                      onChange={(e) => setSettleAccountId(e.target.value)}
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
                  </div>
                  {settleMode === "UPI" && (
                    <div>
                      <FieldLabel>UPI App / Tool (Optional)</FieldLabel>
                      <Select
                        value={settleTool}
                        onChange={(e) => setSettleTool(e.target.value)}
                      >
                        <option value="">Any UPI App</option>
                        {RENT_PLATFORM_PRESETS.map((plat) => (
                          <option
                            key={plat.id}
                            value={plat.id}
                            data-platform-logo={plat.id}
                          >
                            {plat.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                </div>
              )}

              {settleMode === "CREDIT_CARD" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel>Credit Card</FieldLabel>
                    <Select
                      value={settleAccountId}
                      onChange={(e) => setSettleAccountId(e.target.value)}
                      required
                    >
                      <option value="">Select credit card</option>
                      {sortedCreditCards.map((c) => (
                        <option
                          key={c.id}
                          value={c.id}
                          data-bank-logo={c.logo_key || ""}
                          data-bank-hint={`${c.issuer} ${c.card_name}`}
                          data-bank-kind="card"
                        >
                          {c.card_name}
                          {c.last4 ? ` (••${c.last4})` : ""}
                          {c.is_primary ? " (★ Primary)" : ""}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <FieldLabel>Tool / App (Optional)</FieldLabel>
                    <Select
                      value={settleTool}
                      onChange={(e) => setSettleTool(e.target.value)}
                    >
                      <option value="">Direct Card</option>
                      {RENT_PLATFORM_PRESETS.map((plat) => (
                        <option
                          key={plat.id}
                          value={plat.id}
                          data-platform-logo={plat.id}
                        >
                          {plat.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
              )}
            </div>

            <div>
              <FieldLabel>Settlement Notes (Optional)</FieldLabel>
              <Input
                placeholder="e.g. GPay reference or partial settlement note"
                value={settleNotes}
                onChange={(e) => setSettleNotes(e.target.value)}
              />
            </div>

            <SaveStatusNotice
              isPending={isPending}
              label="Recording settlement..."
              error={settleError}
            />

            <div className="flex justify-end gap-2 border-t border-border/60 pt-3">
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => setSettlingDebtId(null)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={isPending}>
                Confirm Settlement
              </Button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Tabs + Optional Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="app-scroll glass inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full p-1"
          role="tablist"
          aria-label="Personal debt sections"
        >
          {(
            [
              ["ACTIVE", `Active (${activeDebts.length})`],
              ["HISTORY", `History (${allHistoryDebts.length})`],
              ["PEOPLE", `People Master (${people.length})`],
            ] as const
          ).map(([section, label]) => (
            <button
              key={section}
              type="button"
              role="tab"
              aria-selected={debtSection === section}
              onClick={() => setDebtSection(section)}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                debtSection === section
                  ? "btn-red"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {debtSection !== "PEOPLE" && personFilterKey && (
          <button
            type="button"
            onClick={() => setPersonFilterKey("")}
            className="inline-flex items-center gap-1.5 rounded-full border border-brand-500/40 bg-brand-500/12 px-3 py-1 text-xs font-medium text-brand-400 transition-colors hover:bg-brand-500/20"
          >
            <span>Filtered: {activeFilterLabel}</span>
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* People Master Section */}
      {debtSection === "PEOPLE" ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name, mobile number, or details..."
                value={personSearch}
                onChange={(e) => setPersonSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Button size="sm" onClick={() => openPersonModal()}>
              <UserPlus className="h-4 w-4" /> Add Person to Master
            </Button>
          </div>

          {personSummaries.length === 0 ? (
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              title="No People in Master Yet"
              description="Add contacts or friends once to track every lent and borrowed amount cleanly across Personal Debts and Reports."
              action={
                <Button size="sm" onClick={() => openPersonModal()}>
                  <UserPlus className="h-3.5 w-3.5" /> Add First Person
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
              {personSummaries.map(
                ({
                  person,
                  lentRemaining,
                  borrowedRemaining,
                  settledTotal,
                  netRemaining,
                  count,
                }) => (
                  <Card
                    key={person.id}
                    className="rounded-[22px] border-border/75"
                  >
                    <CardHeader className="flex flex-row items-center justify-between gap-2.5 space-y-0 p-4 pb-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-xs font-bold text-brand-400">
                          {getInitials(person.name)}
                        </div>
                        <div className="min-w-0">
                          <CardTitle className="truncate text-[15px] font-bold">
                            {person.name}
                          </CardTitle>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                            {person.phone && (
                              <span className="inline-flex items-center gap-1">
                                <Phone className="h-3 w-3" />
                                {person.phone}
                              </span>
                            )}
                            {(person.notes || person.relation) && (
                              <span className="truncate">
                                {person.phone ? "· " : ""}
                                {person.notes || person.relation}
                              </span>
                            )}
                            {!person.phone &&
                              !person.notes &&
                              !person.relation && (
                                <span>
                                  {count} record{count === 1 ? "" : "s"}
                                </span>
                              )}
                          </p>
                        </div>
                      </div>
                      <Badge
                        tone={
                          netRemaining > 0
                            ? "success"
                            : netRemaining < 0
                              ? "danger"
                              : "neutral"
                        }
                      >
                        {netRemaining > 0
                          ? `+${formatCurrency(netRemaining)}`
                          : netRemaining < 0
                            ? formatCurrency(netRemaining)
                            : "Clear"}
                      </Badge>
                    </CardHeader>
                    <CardContent className="space-y-3 px-4 pb-4 pt-0">
                      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-border/60 bg-background/55 p-2.5 text-center text-xs">
                        <div>
                          <span className="block text-[10px] text-muted-foreground">
                            Owed to you
                          </span>
                          <span className="font-bold tabular-nums text-emerald-500">
                            {formatCurrency(lentRemaining)}
                          </span>
                        </div>
                        <div className="border-x border-border/50 px-1">
                          <span className="block text-[10px] text-muted-foreground">
                            You owe
                          </span>
                          <span className="font-bold tabular-nums text-rose-500">
                            {formatCurrency(borrowedRemaining)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-muted-foreground">
                            Settled
                          </span>
                          <span className="font-semibold tabular-nums text-foreground">
                            {formatCurrency(settledTotal)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9 flex-1 rounded-xl text-xs font-semibold"
                          onClick={() => {
                            setPersonFilterKey("");
                            setHistoryFilter("ALL");
                            setDebtSection("HISTORY");
                            setDetailsPersonKey(person.id);
                          }}
                        >
                          View History ({count})
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-9 w-9 shrink-0 rounded-xl"
                          onClick={() => openPersonModal(person)}
                          title="Edit person"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-9 w-9 shrink-0 rounded-xl"
                          onClick={() => setPendingDeletePerson(person)}
                          title="Delete person"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )
              )}
            </div>
          )}
        </div>
      ) : debtSection === "HISTORY" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-card/60 p-1">
              {(
                [
                  ["ALL", "All Entries"],
                  ["ACTIVE", "Active Only"],
                  ["SETTLED", "Settled Only"],
                ] as const
              ).map(([filterKey, filterLabel]) => (
                <button
                  key={filterKey}
                  type="button"
                  onClick={() => setHistoryFilter(filterKey)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    historyFilter === filterKey
                      ? "btn-red"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {filterLabel}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">
              {historyPersonGroups.length} person
              {historyPersonGroups.length === 1 ? "" : "s"}
            </span>
          </div>

          {historyPersonGroups.length === 0 ? (
            <EmptyState
              icon={<Handshake className="h-6 w-6" />}
              title="No Debt History Found"
              description="Active, partial, and settled personal debts grouped by person will appear here."
              action={
                historyFilter !== "ALL" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setHistoryFilter("ALL")}
                  >
                    Show All Entries
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => {
                      resetForm();
                      setShowForm(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Debt Record
                  </Button>
                )
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
              {historyPersonGroups.map((group) => {
                const netRemaining =
                  group.lentRemaining - group.borrowedRemaining;

                return (
                  <Card
                    key={group.key}
                    role="button"
                    tabIndex={0}
                    onClick={() => setDetailsPersonKey(group.key)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setDetailsPersonKey(group.key);
                      }
                    }}
                    className="cursor-pointer rounded-[22px] border-border/75 transition-all hover:border-brand-500/45 active:scale-[0.995]"
                  >
                    <CardHeader className="flex flex-row items-center justify-between gap-2.5 space-y-0 p-4 pb-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-xs font-bold text-brand-400">
                          {getInitials(group.name)}
                        </div>
                        <div className="min-w-0">
                          <CardTitle className="truncate text-[15px] font-bold">
                            {group.name}
                          </CardTitle>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {group.items.length} entr
                            {group.items.length === 1 ? "y" : "ies"}
                            {group.person?.phone
                              ? ` · ${group.person.phone}`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                        {group.activeCount > 0 && (
                          <Badge tone="warning">
                            {group.activeCount} Active
                          </Badge>
                        )}
                        {group.settledCount > 0 && (
                          <Badge tone="success">
                            {group.settledCount} Settled
                          </Badge>
                        )}
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3 px-4 pb-4 pt-0">
                      <div className="grid grid-cols-2 gap-3 rounded-2xl border border-border/60 bg-background/55 p-3">
                        <div className="min-w-0">
                          <span className="block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            {netRemaining < 0 ? "You Owe" : "Pending"}
                          </span>
                          <p
                            className={`mt-0.5 truncate text-lg font-extrabold tracking-tight tabular-nums ${
                              netRemaining > 0
                                ? "text-emerald-500"
                                : netRemaining < 0
                                  ? "text-rose-500"
                                  : "text-foreground"
                            }`}
                          >
                            {formatCurrency(Math.abs(netRemaining))}
                          </p>
                        </div>
                        <div className="min-w-0 border-l border-border/60 pl-3">
                          <span className="block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            Total Settled
                          </span>
                          <p className="mt-0.5 truncate text-base font-bold tabular-nums text-foreground">
                            {formatCurrency(group.totalSettled)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px]">
                        <span className="truncate text-muted-foreground">
                          {netRemaining > 0
                            ? "Owes you"
                            : netRemaining < 0
                              ? "You owe"
                              : "All settled"}
                        </span>
                        <span className="shrink-0 font-semibold text-brand-400">
                          View history ›
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : activeDebts.length === 0 ? (
        <EmptyState
          icon={<Handshake className="h-6 w-6" />}
          title="No Active Personal Debts"
          description="Keep track of money you lent from Bank, Cash, or Credit Card with fees, or borrowed from friends."
          action={
            <Button
              size="sm"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Add Debt Record
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {activeDebts.map((debt) => {
            const pct =
              debt.total_amount > 0
                ? (debt.settled_amount / debt.total_amount) * 100
                : 0;

            return (
              <Card
                key={debt.id}
                role="button"
                tabIndex={0}
                onClick={() => setDetailsDebtId(debt.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setDetailsDebtId(debt.id);
                  }
                }}
                className="cursor-pointer rounded-[22px] border-border/75 transition-all hover:border-brand-500/45 active:scale-[0.995]"
              >
                <CardHeader className="flex flex-row items-center justify-between gap-2.5 space-y-0 p-4 pb-3 sm:p-5 sm:pb-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-xs font-bold text-brand-400">
                      {getInitials(debt.person_name)}
                    </div>
                    <div className="min-w-0">
                      <CardTitle className="truncate text-[15px] font-bold sm:text-base">
                        {debt.person_name}
                      </CardTitle>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {debt.direction === "LENT" ? "Owes you" : "You owe"}
                      </p>
                    </div>
                  </div>
                  <Badge
                    className="shrink-0"
                    tone={debt.status === "PARTIAL" ? "warning" : "danger"}
                  >
                    {debt.status === "OPEN" ? "Active" : "Partial"}
                  </Badge>
                </CardHeader>

                <CardContent className="space-y-3 px-4 pb-4 pt-0 sm:px-5 sm:pb-5">
                  <div className="grid grid-cols-2 gap-3 rounded-2xl border border-border/60 bg-background/55 p-3">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                        Pending
                      </span>
                      <p
                        className={`mt-0.5 truncate text-lg font-extrabold tracking-tight tabular-nums ${
                          debt.direction === "LENT"
                            ? "text-emerald-500"
                            : "text-rose-500"
                        }`}
                      >
                        {formatCurrency(debt.remaining_amount)}
                      </p>
                    </div>
                    <div className="min-w-0 border-l border-border/60 pl-3">
                      <span className="block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                        Total
                      </span>
                      <p className="mt-0.5 truncate text-sm font-bold tabular-nums text-foreground sm:text-base">
                        {formatCurrency(debt.total_amount)}
                      </p>
                    </div>
                  </div>

                  {debt.status === "PARTIAL" && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>
                          Settled {formatCurrency(debt.settled_amount)}
                        </span>
                        <span>of {formatCurrency(debt.total_amount)}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary/80">
                        <div
                          className="h-full rounded-full bg-brand-500"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-muted-foreground">
                      {debt.due_date
                        ? `Due ${formatDate(debt.due_date)}`
                        : debt.source_mode && debt.source_mode !== "NONE"
                          ? getSourceModeLabel(debt.source_mode)
                          : "Personal debt"}
                    </span>
                    <span className="shrink-0 font-semibold text-brand-400">
                      Details ›
                    </span>
                  </div>

                  <div
                    className="flex items-center gap-2 pt-0.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-10 flex-1 rounded-xl font-semibold"
                      disabled={isPending}
                      onClick={() => openSettlementModal(debt)}
                    >
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      Record Settlement
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-10 w-10 shrink-0 rounded-xl"
                      disabled={isPending}
                      onClick={() => startEdit(debt)}
                      title="Edit debt"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-10 w-10 shrink-0 rounded-xl"
                      disabled={isPending}
                      onClick={() => setPendingDelete(debt)}
                      title="Delete debt"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Person Complete History Modal (opened on clicking History card) */}
      {selectedHistoryGroup && (
        <ModalDialog
          open
          onClose={() => setDetailsPersonKey(null)}
          size="lg"
          eyebrow="Complete Person History"
          title={selectedHistoryGroup.name}
          subtitle={
            [
              selectedHistoryGroup.person?.phone,
              selectedHistoryGroup.person?.notes ||
                selectedHistoryGroup.person?.relation,
            ]
              .filter(Boolean)
              .join(" · ") || undefined
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-border/70 bg-background/45 p-3 text-center text-xs">
              <div>
                <span className="text-muted-foreground">Owed to you</span>
                <p className="mt-0.5 text-base font-bold tabular-nums text-emerald-500">
                  {formatCurrency(selectedHistoryGroup.lentRemaining)}
                </p>
              </div>
              <div className="border-x border-border/50 px-1">
                <span className="text-muted-foreground">You owe</span>
                <p className="mt-0.5 text-base font-bold tabular-nums text-rose-500">
                  {formatCurrency(selectedHistoryGroup.borrowedRemaining)}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">Settled</span>
                <p className="mt-0.5 text-base font-semibold tabular-nums text-foreground">
                  {formatCurrency(selectedHistoryGroup.totalSettled)}
                </p>
              </div>
            </div>

            <div className="divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/70 bg-background/35">
              {selectedHistoryGroup.items.map((debt) => (
                <div
                  key={debt.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setDetailsPersonKey(null);
                    setDetailsDebtId(debt.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setDetailsPersonKey(null);
                      setDetailsDebtId(debt.id);
                    }
                  }}
                  className="flex cursor-pointer flex-col gap-2 px-4 py-3 transition-colors hover:bg-accent/25 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-bold ${
                          debt.direction === "LENT"
                            ? "text-emerald-500"
                            : "text-rose-500"
                        }`}
                      >
                        {debt.direction === "LENT" ? "Lent" : "Borrowed"}
                      </span>
                      <span className="text-sm font-bold tabular-nums text-foreground">
                        {formatCurrency(debt.total_amount)}
                      </span>
                      {debt.status === "SETTLED" ? (
                        <Badge tone="success">Settled</Badge>
                      ) : debt.status === "PARTIAL" ? (
                        <Badge tone="warning">Active · Partial</Badge>
                      ) : (
                        <Badge tone="danger">Active</Badge>
                      )}
                      {debt.status !== "SETTLED" && (
                        <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                          ({formatCurrency(debt.remaining_amount)} pending)
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {debt.source_mode && debt.source_mode !== "NONE"
                        ? `From ${
                            debt.source_label ||
                            getSourceModeLabel(debt.source_mode)
                          }${
                            debt.payment_tool
                              ? ` (${formatRentPlatformLabel(debt.payment_tool)})`
                              : ""
                          }`
                        : "Record only"}
                      {debt.settled_mode
                        ? ` · Cleared via ${getSettlementModeLabel(debt.settled_mode)}`
                        : ""}
                      {debt.settled_at
                        ? ` · ${formatDateTime(debt.settled_at, timeFormat)}`
                        : debt.due_date
                          ? ` · Due ${formatDate(debt.due_date)}`
                          : ""}
                      {debt.notes ? ` · ${debt.notes}` : ""}
                    </p>
                  </div>

                  <div
                    className="flex shrink-0 items-center justify-between gap-2 sm:justify-end"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[11px] font-semibold text-brand-400 sm:hidden">
                      Tap for details ›
                    </span>
                    <div className="flex items-center gap-1.5">
                      {debt.status !== "SETTLED" && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 rounded-xl px-2.5 text-xs font-semibold"
                          disabled={isPending}
                          onClick={() => {
                            setDetailsPersonKey(null);
                            openSettlementModal(debt);
                          }}
                        >
                          Settle
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 rounded-xl"
                        disabled={isPending}
                        onClick={() => {
                          setDetailsPersonKey(null);
                          startEdit(debt);
                        }}
                        title="Edit debt"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 rounded-xl"
                        disabled={isPending}
                        onClick={() => {
                          setDetailsPersonKey(null);
                          setPendingDelete(debt);
                        }}
                        title="Delete debt"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </ModalDialog>
      )}

      {/* Mobile & Desktop Full Debt Details Modal */}
      {detailsDebt &&
        (() => {
          const personMeta = resolvePersonMeta(detailsDebt);
          const totalCharges =
            (detailsDebt.fee_amount ?? 0) + (detailsDebt.gst_amount ?? 0);
          const pct =
            detailsDebt.total_amount > 0
              ? (detailsDebt.settled_amount / detailsDebt.total_amount) * 100
              : 0;

          return (
            <ModalDialog
              open
              onClose={() => setDetailsDebtId(null)}
              size="md"
              eyebrow={
                detailsDebt.direction === "LENT"
                  ? "Lent · Owed to You"
                  : "Borrowed · You Owe"
              }
              title={detailsDebt.person_name}
              subtitle={
                personMeta
                  ? [personMeta.phone, personMeta.notes || personMeta.relation]
                      .filter(Boolean)
                      .join(" · ") || undefined
                  : undefined
              }
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={
                      detailsDebt.status === "SETTLED"
                        ? "success"
                        : detailsDebt.status === "PARTIAL"
                          ? "warning"
                          : "danger"
                    }
                  >
                    {detailsDebt.status}
                  </Badge>
                  {detailsDebt.source_mode &&
                    detailsDebt.source_mode !== "NONE" && (
                      <Badge tone="neutral">
                        {getSourceModeLabel(detailsDebt.source_mode)}
                      </Badge>
                    )}
                  {detailsDebt.payment_tool && (
                    <Badge tone="neutral">
                      Tool: {formatRentPlatformLabel(detailsDebt.payment_tool)}
                    </Badge>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-border/70 bg-background/40 p-3.5 text-center text-xs">
                  <div>
                    <span className="text-muted-foreground">Remaining</span>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-foreground">
                      {formatCurrency(detailsDebt.remaining_amount)}
                    </p>
                  </div>
                  <div className="border-x border-border/50 px-1">
                    <span className="text-muted-foreground">Settled</span>
                    <p className="mt-0.5 text-base font-semibold tabular-nums text-emerald-500">
                      {formatCurrency(detailsDebt.settled_amount)}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Principal</span>
                    <p className="mt-0.5 text-base font-semibold tabular-nums text-foreground">
                      {formatCurrency(detailsDebt.total_amount)}
                    </p>
                  </div>
                </div>

                {detailsDebt.total_amount > 0 && (
                  <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-brand-500"
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                )}

                <div className="divide-y divide-border/50 rounded-2xl border border-border/70 bg-background/40 text-xs">
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                    <span className="text-muted-foreground">
                      {detailsDebt.direction === "LENT"
                        ? "Lent From"
                        : "Received Into"}
                    </span>
                    <span className="text-right font-medium text-foreground">
                      {detailsDebt.source_label ||
                        getSourceModeLabel(detailsDebt.source_mode)}
                    </span>
                  </div>
                  {detailsDebt.payment_tool && (
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <span className="text-muted-foreground">
                        Payment Tool
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                        <RentPlatformLogo
                          platform={detailsDebt.payment_tool}
                          size="xs"
                        />
                        {formatRentPlatformLabel(detailsDebt.payment_tool)}
                      </span>
                    </div>
                  )}
                  {totalCharges > 0 && (
                    <>
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                        <span className="text-muted-foreground">
                          CC Fees &amp; GST
                        </span>
                        <span className="font-medium tabular-nums text-amber-500">
                          {formatCurrency(totalCharges)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                        <span className="text-muted-foreground">
                          Total Charged to Card
                        </span>
                        <span className="font-semibold tabular-nums text-foreground">
                          {formatCurrency(
                            detailsDebt.total_amount + totalCharges
                          )}
                        </span>
                      </div>
                    </>
                  )}
                  {detailsDebt.settled_mode && (
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <span className="text-muted-foreground">
                        Last Cleared Via
                      </span>
                      <span className="text-right font-medium text-foreground">
                        {getSettlementModeLabel(detailsDebt.settled_mode)}
                        {detailsDebt.settled_account_label &&
                        detailsDebt.settled_mode !== "NONE" &&
                        detailsDebt.settled_mode !== "CASH"
                          ? ` · ${detailsDebt.settled_account_label}`
                          : ""}
                        {detailsDebt.settled_tool
                          ? ` (${formatRentPlatformLabel(detailsDebt.settled_tool)})`
                          : ""}
                      </span>
                    </div>
                  )}
                  {detailsDebt.due_date && (
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <span className="text-muted-foreground">Due Date</span>
                      <span className="font-medium text-foreground">
                        {formatDate(detailsDebt.due_date)}
                      </span>
                    </div>
                  )}
                  {detailsDebt.settled_at && (
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <span className="text-muted-foreground">Settled At</span>
                      <span className="font-medium text-foreground">
                        {formatDateTime(detailsDebt.settled_at, timeFormat)}
                      </span>
                    </div>
                  )}
                  {detailsDebt.notes && (
                    <div className="px-3.5 py-2.5">
                      <span className="block text-muted-foreground">Notes</span>
                      <p className="mt-1 leading-relaxed text-foreground">
                        {detailsDebt.notes}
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
                      onClick={() => startEdit(detailsDebt)}
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isPending}
                      onClick={() => {
                        setPendingDelete(detailsDebt);
                        setDetailsDebtId(null);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" /> Delete
                    </Button>
                  </div>
                  {detailsDebt.status !== "SETTLED" ? (
                    <Button
                      size="sm"
                      disabled={isPending}
                      onClick={() => openSettlementModal(detailsDebt)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Record Settlement
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDetailsDebtId(null)}
                    >
                      Close
                    </Button>
                  )}
                </div>
              </div>
            </ModalDialog>
          );
        })()}

      {/* Add / Edit Person Master Modal */}
      <ModalDialog
        open={showPersonModal}
        onClose={() => {
          if (!isPending) setShowPersonModal(false);
        }}
        disabled={isPending}
        size="sm"
        eyebrow="People Master"
        title={editingPersonId ? "Edit Person" : "Add Person"}
      >
        <form onSubmit={handlePersonSave} className="space-y-3.5">
          <div>
            <FieldLabel>Name (Required)</FieldLabel>
            <Input
              placeholder="Full name"
              value={pmName}
              onChange={(e) => setPmName(e.target.value)}
              required
              maxLength={100}
            />
          </div>
          <div>
            <FieldLabel>Mobile Number (Optional)</FieldLabel>
            <Input
              type="tel"
              placeholder="e.g. 9876543210"
              value={pmPhone}
              onChange={(e) => setPmPhone(e.target.value)}
              maxLength={40}
            />
          </div>
          <div>
            <FieldLabel>Details (Optional)</FieldLabel>
            <Input
              placeholder="Optional details (relation, notes, etc.)"
              value={pmNotes}
              onChange={(e) => setPmNotes(e.target.value)}
              maxLength={300}
            />
          </div>
          <SaveStatusNotice
            isPending={isPending}
            label="Saving person..."
            error={pmError}
          />
          <div className="flex justify-end gap-2 border-t border-border/60 pt-3">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setShowPersonModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={isPending}>
              {editingPersonId ? "Update Person" : "Save Person"}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {editingId && pendingEditPayload && (
        <ConfirmDialog
          open
          tone="brand"
          title={`Confirm changes to "${pendingEditPayload.person_name}"?`}
          description={`Update this ${pendingEditPayload.direction === "LENT" ? "Lent" : "Borrowed"} debt record (${formatCurrency(pendingEditPayload.total_amount)}${
            pendingEditPayload.settled_amount > 0
              ? ` · ${formatCurrency(pendingEditPayload.settled_amount)} settled`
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
                await updateDebtAction(targetId, payloadToSave);
                resetForm();
              } catch (err) {
                setPendingEditPayload(null);
                setFormError(
                  getActionErrorMessage(err, "Failed to update debt record.")
                );
              }
            });
          }}
        />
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

      {pendingDeletePerson && (
        <ConfirmDialog
          open
          title={`Remove "${pendingDeletePerson.name}" from Person Master?`}
          description="Existing debt history entries will keep their name, while the contact will be removed from Person Master."
          confirmLabel="Remove"
          pendingLabel="Removing..."
          isPending={isPending}
          onCancel={() => setPendingDeletePerson(null)}
          onConfirm={() => {
            const target = pendingDeletePerson;
            startTransition(async () => {
              await deleteDebtPersonAction(target.id);
              setPendingDeletePerson(null);
            });
          }}
        />
      )}
    </div>
  );
}
