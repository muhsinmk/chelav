import { describe, expect, it } from "vitest";
import {
  advanceDateByCycle,
  buildPeriodReport,
  calculateRentBreakdown,
  computeMonthlyBudgetProgress,
  getCreditCardDueReminders,
  getNextDueDate,
  getPrimaryCreditCard,
  getPrimaryDebitAccount,
  getSecondaryDebitAccount,
  getUpcomingBillsNext7Days,
  parseTransactionsCsv,
} from "@/lib/finance-logic";
import type { FinanceSnapshot } from "@/types/finance";

const baseSnapshot: FinanceSnapshot = {
  transactions: [
    {
      id: "TX1",
      date: "2026-04-02",
      type: "INCOME",
      category: "Salary",
      amount: 100000,
      base_rent_amount: 0,
      platform_fee: 0,
      bank_fee_gst: 0,
      payment_mode: "BANK_TRANSFER",
      account_id: "ACC1",
      account_name: "HDFC",
      tags: "",
      notes: "",
      created_at: "2026-04-02T00:00:00Z",
    },
    {
      id: "TX2",
      date: "2026-04-05",
      type: "RENT",
      category: "Rent",
      amount: 25645,
      base_rent_amount: 25000,
      platform_fee: 350,
      bank_fee_gst: 295,
      payment_mode: "CREDIT_CARD",
      account_id: "CC1",
      account_name: "Infinia",
      tags: "rent",
      notes: "",
      created_at: "2026-04-05T00:00:00Z",
    },
    {
      id: "TX3",
      date: "2026-04-10",
      type: "EXPENSE",
      category: "Food & Dining",
      amount: 4500,
      base_rent_amount: 0,
      platform_fee: 0,
      bank_fee_gst: 0,
      payment_mode: "UPI",
      account_id: "ACC1",
      account_name: "HDFC",
      tags: "",
      notes: "",
      created_at: "2026-04-10T00:00:00Z",
    },
  ],
  creditCards: [
    {
      id: "CC1",
      card_name: "Infinia",
      issuer: "HDFC",
      last4: "1234",
      credit_limit: 500000,
      used_amount: 25645,
      available_balance: 474355,
      statement_date: 5,
      due_date: 14,
      reward_rate_pct: 3.3,
      status: "ACTIVE",
      updated_at: "2026-04-05T00:00:00Z",
    },
  ],
  debitAccounts: [],
  loans: [
    {
      id: "LOAN1",
      loan_name: "MacBook EMI",
      lender: "HDFC",
      loan_type: "CC_EMI",
      linked_card_id: "CC1",
      principal_amount: 120000,
      interest_rate_pct: 12,
      tenure_months: 12,
      monthly_emi: 10661,
      paid_installments: 3,
      remaining_installments: 9,
      next_emi_date: "2026-04-15",
      status: "ACTIVE",
    },
  ],
  debts: [
    {
      id: "DEBT1",
      person_name: "Alex",
      direction: "BORROWED",
      total_amount: 2000,
      settled_amount: 0,
      remaining_amount: 2000,
      due_date: "2026-04-16",
      status: "OPEN",
      notes: "",
      updated_at: "2026-04-01T00:00:00Z",
    },
  ],
  subscriptions: [
    {
      id: "SUB1",
      service_name: "iCloud+",
      category: "Cloud",
      amount: 219,
      billing_cycle: "MONTHLY",
      payment_mode: "CREDIT_CARD",
      account_id: "CC1",
      next_renewal_date: "2026-04-13",
      auto_debit: true,
      status: "ACTIVE",
    },
  ],
  rewards: [
    {
      id: "RWD1",
      date: "2026-04-06",
      reward_type: "CASHBACK",
      source_brand: "HDFC SmartBuy",
      transaction_id: "TX2",
      card_id: "CC1",
      gross_spend: 25645,
      reward_value: 800,
      net_effective_spend: 24845,
      gift_card_balance: 0,
      expiry_date: "",
      status: "ACTIVE",
      notes: "",
    },
  ],
  budgets: [
    {
      id: "BDG1",
      category: "Food & Dining",
      monthly_limit: 5000,
      updated_at: "2026-04-01T00:00:00Z",
    },
    {
      id: "BDG2",
      category: "Rent",
      monthly_limit: 20000,
      updated_at: "2026-04-01T00:00:00Z",
    },
  ],
};

describe("finance-logic", () => {
  it("clamps due day for shorter months", () => {
    const due = getNextDueDate(31, new Date(2026, 1, 10)); // Feb 2026
    expect(due.getFullYear()).toBe(2026);
    expect(due.getMonth()).toBe(1);
    expect(due.getDate()).toBe(28);
  });

  it("advances renewal dates safely across month ends", () => {
    expect(advanceDateByCycle("2026-01-31", "MONTHLY")).toBe("2026-02-28");
    expect(advanceDateByCycle("2026-01-31", "QUARTERLY")).toBe("2026-04-30");
    expect(advanceDateByCycle("2024-02-29", "YEARLY")).toBe("2025-02-28");
  });

  it("calculates rent surcharge breakdown", () => {
    const res = calculateRentBreakdown(25000, 350, 295);
    expect(res.totalFees).toBe(645);
    expect(res.totalCost).toBe(25645);
    expect(res.surchargePct).toBeCloseTo(2.58, 2);
  });

  it("computes credit card reminders and upcoming 7-day bills", () => {
    const ref = new Date(2026, 3, 12); // 2026-04-12
    const reminders = getCreditCardDueReminders(baseSnapshot.creditCards, ref);
    expect(reminders).toHaveLength(1);
    expect(reminders[0].daysLeft).toBe(2);
    expect(reminders[0].urgency).toBe("SOON");

    const upcoming = getUpcomingBillsNext7Days(baseSnapshot, ref);
    expect(upcoming.map((u) => u.kind)).toEqual([
      "SUBSCRIPTION",
      "CREDIT_CARD",
      "EMI",
      "DEBT",
    ]);
  });

  it("builds monthly and custom category-filtered reports", () => {
    const ref = new Date(2026, 3, 20);
    const monthly = buildPeriodReport(baseSnapshot, "MONTHLY", ref);
    expect(monthly.totalIncome).toBe(100000);
    expect(monthly.totalOutflow).toBe(30145);
    expect(monthly.totalRentBase).toBe(25000);
    expect(monthly.totalRentAndBankFees).toBe(645);
    expect(monthly.totalCashbackSaved).toBe(800);
    expect(monthly.netEffectiveOutflow).toBe(29345);

    const custom = buildPeriodReport(baseSnapshot, "CUSTOM", ref, {
      startDate: "2026-04-06",
      endDate: "2026-04-15",
      category: "Food & Dining",
    });
    expect(custom.transactions).toHaveLength(1);
    expect(custom.totalOutflow).toBe(4500);
  });

  it("computes monthly budget utilization statuses", () => {
    const budgets = computeMonthlyBudgetProgress(
      baseSnapshot.budgets,
      baseSnapshot.transactions,
      new Date(2026, 3, 15)
    );
    expect(budgets[0].category).toBe("Rent");
    expect(budgets[0].status).toBe("OVER");
    expect(budgets[1].category).toBe("Food & Dining");
    expect(budgets[1].status).toBe("WARN"); // 4500 / 5000 = 90%
  });

  it("parses CSV exports including quoted commas and flags invalid rows", () => {
    const csv = [
      "Date,Type,Category,Amount,Payment Mode,Notes",
      '2026-04-12,EXPENSE,"Food & Dining",450.50,UPI,"Lunch, ""team"""',
      "bad-date,EXPENSE,Other,100,CASH,Skip me",
    ].join("\n");

    const parsed = parseTransactionsCsv(csv);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.errors).toHaveLength(1);
    expect(parsed.rows[0].amount).toBe(450.5);
    expect(parsed.rows[0].notes).toBe('Lunch, "team"');
  });

  it("picks primary credit cards and debit accounts with sensible fallbacks", () => {
    const cards = [
      { ...baseSnapshot.creditCards[0], id: "CC_OLD", is_primary: false },
      {
        ...baseSnapshot.creditCards[0],
        id: "CC_PRI",
        card_name: "Imperio",
        is_primary: true,
      },
    ];
    expect(getPrimaryCreditCard(cards)?.id).toBe("CC_PRI");

    const frozenPrimary = [
      {
        ...baseSnapshot.creditCards[0],
        id: "CC_FRZ",
        status: "FROZEN" as const,
        is_primary: true,
      },
      {
        ...baseSnapshot.creditCards[0],
        id: "CC_ACT",
        status: "ACTIVE" as const,
        is_primary: false,
      },
    ];
    expect(getPrimaryCreditCard(frozenPrimary)?.id).toBe("CC_FRZ");

    const debits = [
      {
        id: "ACC1",
        account_name: "Savings 1",
        bank_name: "SBI",
        account_type: "SAVINGS" as const,
        last4: "1111",
        current_balance: 5000,
        total_inflow: 5000,
        total_outflow: 0,
        updated_at: "2026-04-01T00:00:00Z",
        is_primary: false,
      },
      {
        id: "ACC2",
        account_name: "Salary",
        bank_name: "Federal",
        account_type: "SAVINGS" as const,
        last4: "2222",
        current_balance: 25000,
        total_inflow: 25000,
        total_outflow: 0,
        updated_at: "2026-04-01T00:00:00Z",
        is_primary: true,
      },
    ];
    expect(getPrimaryDebitAccount(debits)?.id).toBe("ACC2");
    expect(getSecondaryDebitAccount(debits)?.id).toBe("ACC1");
    expect(getPrimaryDebitAccount([{ ...debits[0] }])?.id).toBe("ACC1");
    expect(getSecondaryDebitAccount([{ ...debits[0] }])).toBeUndefined();
  });
});
