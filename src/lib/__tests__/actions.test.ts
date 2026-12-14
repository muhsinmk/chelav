import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockDb,
  mockInserts,
  mockUpdates,
  mockDeletes,
  selectQueue,
  deleteReturnQueue,
  updateReturnQueue,
  invalidateCalls,
} = vi.hoisted(() => {
  const inserts: Array<{ table: unknown; values: unknown }> = [];
  const updates: Array<{ table: unknown; values: unknown }> = [];
  const deletes: Array<{ table: unknown }> = [];
  const sQueue: Array<unknown[]> = [];
  const dQueue: Array<unknown[]> = [];
  const uQueue: Array<unknown[]> = [];
  const invCalls: Array<{ email: string; scopes: unknown }> = [];

  const nextSelect = () => Promise.resolve(sQueue.shift() ?? []);
  const nextDelete = () => Promise.resolve(dQueue.shift() ?? []);
  const nextUpdate = () => Promise.resolve(uQueue.shift() ?? []);

  const db = {
    select: () => ({
      from: () => {
        const makeResult = () => {
          let resolved: Promise<unknown[]> | null = null;
          const run = () => (resolved ??= nextSelect());
          return {
            then: (
              onFulfilled?: (v: unknown[]) => unknown,
              onRejected?: (e: unknown) => unknown
            ) => run().then(onFulfilled, onRejected),
            limit: () => run(),
          };
        };
        return {
          where: () => makeResult(),
          limit: () => nextSelect(),
        };
      },
    }),
    insert: (table: unknown) => ({
      values: (values: unknown) => {
        inserts.push({ table, values });
        return Promise.resolve();
      },
    }),
    update: (table: unknown) => ({
      set: (values: unknown) => ({
        where: () => {
          updates.push({ table, values });
          const base = Promise.resolve();
          return Object.assign(base, {
            returning: () => nextUpdate(),
          });
        },
      }),
    }),
    delete: (table: unknown) => ({
      where: () => {
        deletes.push({ table });
        const base = Promise.resolve();
        return Object.assign(base, {
          returning: () => nextDelete(),
        });
      },
    }),
  };

  return {
    mockDb: db,
    mockInserts: inserts,
    mockUpdates: updates,
    mockDeletes: deletes,
    selectQueue: sQueue,
    deleteReturnQueue: dQueue,
    updateReturnQueue: uQueue,
    invalidateCalls: invCalls,
  };
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  updateTag: vi.fn(),
  revalidateTag: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({
  requireUserEmail: vi.fn().mockResolvedValue("tester@example.com"),
}));
vi.mock("@/db", () => ({
  db: mockDb,
  budgets: { name: "budgets", id: "id", userEmail: "userEmail" },
  categories: { name: "categories", id: "id", userEmail: "userEmail" },
  creditCards: {
    name: "creditCards",
    id: "id",
    userEmail: "userEmail",
    isPrimary: "isPrimary",
    usedAmount: "usedAmount",
    creditLimit: "creditLimit",
  },
  debitAccounts: {
    name: "debitAccounts",
    id: "id",
    userEmail: "userEmail",
    isPrimary: "isPrimary",
    currentBalance: "currentBalance",
    totalInflow: "totalInflow",
    totalOutflow: "totalOutflow",
  },
  debtPeople: { name: "debtPeople", id: "id", userEmail: "userEmail" },
  debts: {
    name: "debts",
    id: "id",
    userEmail: "userEmail",
    personId: "personId",
    sourceAccountId: "sourceAccountId",
    settledAccountId: "settledAccountId",
  },
  loansEmis: {
    name: "loansEmis",
    id: "id",
    userEmail: "userEmail",
    creditAccountId: "creditAccountId",
    linkedCardId: "linkedCardId",
  },
  rewardsCashback: {
    name: "rewardsCashback",
    id: "id",
    userEmail: "userEmail",
  },
  subscriptions: { name: "subscriptions", id: "id", userEmail: "userEmail" },
  transactions: { name: "transactions", id: "id", userEmail: "userEmail" },
}));
vi.mock("@/app/actions/_shared", async () => {
  const actual = await vi.importActual<typeof import("@/app/actions/_shared")>(
    "@/app/actions/_shared"
  );
  return {
    ...actual,
    invalidateUserCache: (email: string, scopes: unknown) => {
      invalidateCalls.push({ email, scopes });
    },
  };
});

import { addDebitAccountAction } from "@/app/actions/accounts";
import { addCreditCardAction } from "@/app/actions/cards";
import { addDebtAction, settleDebtAction } from "@/app/actions/debts";
import { addLoanEmiAction } from "@/app/actions/loans";
import { deleteRecordAction } from "@/app/actions/records";

describe("server actions validation and edge guards", () => {
  beforeEach(() => {
    mockInserts.length = 0;
    mockUpdates.length = 0;
    mockDeletes.length = 0;
    selectQueue.length = 0;
    deleteReturnQueue.length = 0;
    updateReturnQueue.length = 0;
    invalidateCalls.length = 0;
  });

  it("auto-promotes first debit account and first credit card to primary", async () => {
    selectQueue.push([]); // no existing primary bank
    await addDebitAccountAction({
      account_name: "Salary",
      bank_name: "Federal Bank",
      account_type: "SAVINGS",
      last4: "1234",
      current_balance: 5000,
      is_primary: false,
    });
    expect(mockInserts[0].values).toMatchObject({
      accountName: "Salary",
      isPrimary: true,
    });

    mockInserts.length = 0;
    selectQueue.push([]); // no existing primary card
    await addCreditCardAction({
      card_name: "Millennia",
      issuer: "HDFC",
      credit_limit: 100000,
      statement_date: 5,
      due_date: 25,
      is_primary: false,
    });
    expect(mockInserts[0].values).toMatchObject({
      cardName: "Millennia",
      isPrimary: true,
    });
  });

  it("rejects settling an already settled debt", async () => {
    selectQueue.push([
      {
        id: "DEBT_1",
        userEmail: "tester@example.com",
        personName: "Alex",
        direction: "LENT",
        totalAmount: 1000,
        settledAmount: 1000,
        remainingAmount: 0,
        status: "SETTLED",
      },
    ]);

    await expect(
      settleDebtAction("DEBT_1", 100, "", { payment_mode: "CASH" })
    ).rejects.toThrow("already fully settled");
    expect(mockUpdates).toHaveLength(0);
    expect(mockInserts).toHaveLength(0);
  });

  it("charges credit card principal + fees + gst when lending via CC", async () => {
    // Promise.all order in addDebtAction: resolveOrCreatePerson (select debtPeople),
    // then fetchAccountLookup (select creditCards, select debitAccounts)
    selectQueue.push(
      [], // debtPeople empty -> auto creates person
      [{ id: "CC_1", cardName: "Imperio", last4: "4321" }], // creditCards
      [] // debitAccounts
    );

    const res = await addDebtAction({
      person_name: "Sam",
      direction: "LENT",
      total_amount: 5000,
      source_mode: "CREDIT_CARD",
      source_account_id: "CC_1",
      payment_tool: "cred",
      fee_amount: 100,
      gst_amount: 18,
      affect_balance_on_create: true,
    });

    expect(res.ok).toBe(true);
    const txInsert = mockInserts.find(
      (i) => (i.table as { name: string }).name === "transactions"
    );
    expect(txInsert?.values).toMatchObject({
      type: "EXPENSE",
      category: "Personal Debt Lent",
      amount: 5118,
      baseRentAmount: 5000,
      platformFee: 100,
      bankFeeGst: 18,
      rentPlatform: "cred",
      paymentMode: "CREDIT_CARD",
      accountId: "CC_1",
    });
  });

  it("allows already_spent gold loan while enforcing positive principal and credits bank when fresh", async () => {
    await expect(
      addLoanEmiAction({
        loan_name: "Gold Loan",
        loan_type: "GOLD_LOAN",
        principal_amount: 0,
        tenure_months: 1,
        monthly_emi: 0,
        end_date: "2027-01-01",
        already_spent: true,
      })
    ).rejects.toThrow();

    // Fresh Personal Loan credited to bank
    selectQueue.push([{ id: "ACC_1", accountName: "Primary", last4: "9999" }]);
    const res = await addLoanEmiAction({
      loan_name: "Personal Loan",
      loan_type: "PERSONAL_LOAN",
      principal_amount: 25000,
      tenure_months: 12,
      monthly_emi: 2200,
      already_spent: false,
      credit_mode: "BANK",
      credit_account_id: "ACC_1",
      credit_balance_on_create: true,
    });
    expect(res.ok).toBe(true);
    const txInsert = mockInserts.find(
      (i) => (i.table as { name: string }).name === "transactions"
    );
    expect(txInsert?.values).toMatchObject({
      type: "INCOME",
      category: "Loan Disbursement",
      amount: 25000,
      accountId: "ACC_1",
    });
  });

  it("promotes next primary debit account and clears deleted account links on deleteRecordAction", async () => {
    deleteReturnQueue.push([{ id: "ACC_OLD" }]);
    selectQueue.push([{ id: "ACC_NEXT", isPrimary: false }]);

    await deleteRecordAction("Debit_Accounts", "ACC_OLD");

    expect(mockDeletes).toHaveLength(1);
    const debitPromotion = mockUpdates.find(
      (u) =>
        (u.table as { name: string }).name === "debitAccounts" &&
        (u.values as { isPrimary?: boolean }).isPrimary === true
    );
    expect(debitPromotion).toBeDefined();
    const loanRelink = mockUpdates.find(
      (u) =>
        (u.table as { name: string }).name === "loansEmis" &&
        (u.values as { creditAccountId?: string }).creditAccountId ===
          "ACC_NEXT"
    );
    expect(loanRelink).toBeDefined();
    expect(invalidateCalls.at(-1)?.scopes).toEqual([
      "accounts",
      "loans",
      "debts",
    ]);
  });
});
