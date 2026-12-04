"use client";

import { useState, useTransition } from "react";
import { Building2, Pencil, Plus, Trash2 } from "lucide-react";
import {
  addDebitAccountAction,
  deleteRecordAction,
  updateDebitAccountAction,
} from "@/app/actions/finance";
import { formatCurrency } from "@/lib/utils";
import type { DebitAccount } from "@/types/finance";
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

export function AccountsView({ accounts }: { accounts: DebitAccount[] }) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [accountName, setAccountName] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountType, setAccountType] =
    useState<DebitAccount["account_type"]>("SAVINGS");
  const [last4, setLast4] = useState("");
  const [balance, setBalance] = useState("");
  const [logoKey, setLogoKey] = useState("");

  const common = useCommonActions();

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setAccountName("");
    setBankName("");
    setAccountType("SAVINGS");
    setLast4("");
    setBalance("");
    setLogoKey("");
  };

  const startEdit = (acc: DebitAccount) => {
    setEditingId(acc.id);
    setAccountName(acc.account_name);
    setBankName(acc.bank_name);
    setAccountType(acc.account_type);
    setLast4(acc.last4);
    setBalance(String(acc.current_balance));
    setLogoKey(acc.logo_key || "");
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      account_name: accountName,
      bank_name: bankName,
      account_type: accountType,
      last4,
      current_balance: Number(balance) || 0,
      logo_key: logoKey,
    };

    startTransition(async () => {
      if (editingId) {
        await updateDebitAccountAction(editingId, payload);
      } else {
        await addDebitAccountAction(payload);
      }
      resetForm();
    });
  };

  return (
    <div className="space-y-6">
      <PageHero
        label="Total balance"
        value={accounts.reduce((s, a) => s + a.current_balance, 0)}
        stats={[
          {
            label: "Inflow",
            value: accounts.reduce((s, a) => s + a.total_inflow, 0),
            tone: "positive",
          },
          {
            label: "Outflow",
            value: accounts.reduce((s, a) => s + a.total_outflow, 0),
            tone: "negative",
          },
        ]}
        actions={[
          {
            label: "Add account",
            icon: Plus,
            primary: true,
            onClick: () => {
              const opening = !(showForm && !editingId);
              resetForm();
              if (opening) setShowForm(true);
            },
          },
          common.deposit,
          common.transfer,
          common.more,
        ]}
      />

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>
              {editingId
                ? "Edit Bank / Debit Account"
                : "New Bank / Debit Account"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit}
              className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3"
            >
              <div>
                <FieldLabel>Bank Logo</FieldLabel>
                <BankLogoPicker
                  value={logoKey}
                  kind="bank"
                  bankHint={`${bankName} ${accountName}`}
                  onChange={(nextKey, bankLabel) => {
                    setLogoKey(nextKey);
                    if (bankLabel && !bankName.trim()) {
                      setBankName(bankLabel);
                    }
                  }}
                />
              </div>
              <div>
                <FieldLabel>Account Name</FieldLabel>
                <Input
                  placeholder="e.g. Federal Salary"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>Bank / Provider</FieldLabel>
                <Input
                  placeholder="e.g. Federal Bank"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>Account Type</FieldLabel>
                <Select
                  value={accountType}
                  onChange={(e) =>
                    setAccountType(
                      e.target.value as DebitAccount["account_type"]
                    )
                  }
                >
                  <option value="SAVINGS">Savings</option>
                  <option value="CHECKING">Checking</option>
                  <option value="WALLET">UPI / Wallet</option>
                </Select>
              </div>
              <div>
                <FieldLabel>Last 4 Digits</FieldLabel>
                <Input
                  placeholder="1234"
                  maxLength={4}
                  value={last4}
                  onChange={(e) => setLast4(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>
                  {editingId ? "Current Balance" : "Opening Balance"}
                </FieldLabel>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={balance}
                  onChange={(e) => setBalance(e.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending
                    ? "Saving..."
                    : editingId
                      ? "Update Account"
                      : "Save Account"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {accounts.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6" />}
          title="No bank or wallet accounts added"
          description="Add your savings, checking, or UPI wallet accounts to monitor liquid balances."
          action={
            <Button size="sm" onClick={() => setShowForm(true)}>
              <Plus className="h-3.5 w-3.5" /> Add Account
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {accounts.map((acc) => (
            <Card key={acc.id}>
              <CardHeader className="flex flex-row items-start justify-between space-y-0">
                <div className="flex items-center gap-2.5">
                  <BankLogo
                    logoKey={acc.logo_key}
                    hint={`${acc.bank_name} ${acc.account_name}`}
                    kind="bank"
                    size="md"
                  />
                  <div>
                    <CardTitle>{acc.account_name}</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {acc.bank_name} · ••{acc.last4}
                    </p>
                  </div>
                </div>
                <Badge>{acc.account_type}</Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <span className="text-xs text-muted-foreground">
                    Current Balance
                  </span>
                  <p className="text-2xl font-bold tabular-nums">
                    {formatCurrency(acc.current_balance)}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs">
                  <div>
                    <span className="text-muted-foreground">Total Inflow</span>
                    <p className="font-semibold tabular-nums text-emerald-500">
                      +{formatCurrency(acc.total_inflow)}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Total Outflow</span>
                    <p className="font-semibold tabular-nums text-rose-500">
                      -{formatCurrency(acc.total_outflow)}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end gap-1 border-t border-border pt-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    onClick={() => startEdit(acc)}
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        await deleteRecordAction("Debit_Accounts", acc.id);
                      })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
