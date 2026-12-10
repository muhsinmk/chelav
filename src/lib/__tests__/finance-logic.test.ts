import { describe, expect, it } from "vitest";
import {
  advanceDateByCycle,
  advanceMonthlyDateWithDay,
  buildPeriodReport,
  calculateLoanInterestRatePct,
  calculateRentBreakdown,
  collectTransactionBalanceDeltas,
  computeAssetTransactionSummary,
  computeMonthlyBudgetProgress,
  createEmptyBalanceDeltaPlan,
  estimateLoanEndDate,
  filterByHomePeriod,
  formatDayGroupLabel,
  formatMonthLabel,
  formatOrdinalDay,
  formatPaymentModeLabel,
  getCreditCardDueReminders,
  getCurrentLoanEmiAmount,
  getEffectiveEmiDay,
  getHomePeriodDateRange,
  getHomePeriodLabel,
  getLoanRemainingTotal,
  getNextDueDate,
  getPrimaryCreditCard,
  getPrimaryDebitAccount,
  getSecondaryDebitAccount,
  getTransactionsForAsset,
  getUpcomingBillsNext7Days,
  groupTransactionsByDay,
  listAvailableMonths,
  parseTransactionsCsv,
  shiftMonthKey,
  validateLoanScheduleDates,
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

  it("formats payment modes cleanly", () => {
    expect(formatPaymentModeLabel("UPI")).toBe("UPI");
    expect(formatPaymentModeLabel("CREDIT_CARD")).toBe("Credit Card");
    expect(formatPaymentModeLabel("DEBIT_CARD")).toBe("Debit Card");
    expect(formatPaymentModeLabel("BANK_TRANSFER")).toBe("Bank Transfer");
    expect(formatPaymentModeLabel("CASH")).toBe("Cash");
  });

  it("shifts and lists available months descending including current month", () => {
    expect(shiftMonthKey("2026-01", -1)).toBe("2025-12");
    expect(shiftMonthKey("2026-12", 1)).toBe("2027-01");
    expect(formatMonthLabel("2026-12")).toBe("December 2026");

    const months = listAvailableMonths(
      [{ date: "2026-10-03" }, { date: "2026-11-15" }, { date: "2026-10-28" }],
      "2026-12"
    );
    expect(months).toEqual(["2026-12", "2026-11", "2026-10"]);
  });

  it("groups transactions by day with Today and Yesterday labels", () => {
    const todayYmd = "2026-12-10";
    expect(formatDayGroupLabel("2026-12-10", todayYmd)).toBe("Today");
    expect(formatDayGroupLabel("2026-12-09", todayYmd)).toBe("Yesterday");
    expect(formatDayGroupLabel("2026-12-05", todayYmd)).toContain("Dec");

    const groups = groupTransactionsByDay(
      [
        {
          ...baseSnapshot.transactions[2],
          id: "T1",
          date: "2026-12-10",
          type: "EXPENSE",
          amount: 500,
          created_at: "2026-12-10T12:00:00Z",
        },
        {
          ...baseSnapshot.transactions[0],
          id: "T2",
          date: "2026-12-10",
          type: "INCOME",
          amount: 2000,
          created_at: "2026-12-10T10:00:00Z",
        },
        {
          ...baseSnapshot.transactions[2],
          id: "T3",
          date: "2026-12-09",
          type: "EXPENSE",
          amount: 300,
          created_at: "2026-12-09T08:00:00Z",
        },
      ],
      todayYmd
    );

    expect(groups).toHaveLength(2);
    expect(groups[0].label).toBe("Today");
    expect(groups[0].items.map((t) => t.id)).toEqual(["T1", "T2"]);
    expect(groups[0].inflow).toBe(2000);
    expect(groups[0].outflow).toBe(500);
    expect(groups[1].label).toBe("Yesterday");
    expect(groups[1].outflow).toBe(300);
  });

  it("filters items accurately for Week, Month, and Year home periods", () => {
    const todayYmd = "2026-12-10";
    expect(getHomePeriodDateRange("WEEK", todayYmd)).toEqual({
      startYmd: "2026-12-04",
      endYmd: "2026-12-10",
    });
    expect(getHomePeriodDateRange("MONTH", todayYmd)).toEqual({
      startYmd: "2026-12-01",
      endYmd: "2026-12-31",
    });
    expect(getHomePeriodDateRange("YEAR", todayYmd)).toEqual({
      startYmd: "2026-01-01",
      endYmd: "2026-12-31",
    });

    const items = [
      { id: "a", date: "2025-12-31" },
      { id: "b", date: "2026-11-30" },
      { id: "c", date: "2026-12-01" },
      { id: "d", date: "2026-12-06" },
      { id: "e", date: "2026-12-10" },
    ];
    expect(
      filterByHomePeriod(items, "WEEK", todayYmd).map((i) => i.id)
    ).toEqual(["d", "e"]);
    expect(
      filterByHomePeriod(items, "MONTH", todayYmd).map((i) => i.id)
    ).toEqual(["c", "d", "e"]);
    expect(
      filterByHomePeriod(items, "YEAR", todayYmd).map((i) => i.id)
    ).toEqual(["b", "c", "d", "e"]);

    // Previous year (offset = -1 -> 2025), previous month (-1 -> Nov 2026), previous week (-1 -> Nov 27..Dec 3)
    expect(getHomePeriodDateRange("YEAR", todayYmd, -1)).toEqual({
      startYmd: "2025-01-01",
      endYmd: "2025-12-31",
    });
    expect(getHomePeriodLabel("YEAR", todayYmd, -1)).toBe("2025");
    expect(
      filterByHomePeriod(items, "YEAR", todayYmd, -1).map((i) => i.id)
    ).toEqual(["a"]);
    expect(
      filterByHomePeriod(items, "MONTH", todayYmd, -1).map((i) => i.id)
    ).toEqual(["b"]);
  });

  it("filters and summarizes transactions linked to a credit card or bank account", () => {
    const txs = [
      ...baseSnapshot.transactions,
      {
        id: "TX4",
        date: "2026-04-12",
        type: "TRANSFER" as const,
        category: "Credit Card Bill Payment",
        amount: 5000,
        base_rent_amount: 0,
        platform_fee: 0,
        bank_fee_gst: 0,
        payment_mode: "BANK_TRANSFER" as const,
        account_id: "ACC1",
        account_name: "HDFC",
        to_account_id: "CC1",
        to_account_name: "Infinia",
        tags: "",
        notes: "Bill Pay",
        created_at: "2026-04-12T09:00:00Z",
      },
    ];

    const ccTxs = getTransactionsForAsset(txs, "CC1");
    expect(ccTxs.map((t) => t.id)).toEqual(["TX4", "TX2"]);
    expect(computeAssetTransactionSummary(ccTxs, "CC1")).toEqual({
      count: 2,
      inflow: 5000,
      outflow: 25645,
    });

    const accTxs = getTransactionsForAsset(txs, "ACC1");
    expect(accTxs.map((t) => t.id)).toEqual(["TX4", "TX3", "TX1"]);
    expect(computeAssetTransactionSummary(accTxs, "ACC1")).toEqual({
      count: 3,
      inflow: 100000,
      outflow: 9500,
    });
  });

  it("computes net zero delta when editing an existing RENT or EXPENSE transaction without balance changes", () => {
    const lookup = {
      hasCard: (id: string) => id === "CC1",
      hasDebit: (id: string) => id === "ACC1" || id === "ACC2",
    };

    const existingRent = {
      type: "RENT" as const,
      amount: 2587.5,
      baseRentAmount: 2500,
      paymentMode: "CREDIT_CARD" as const,
      accountId: "CC1",
      toAccountId: "ACC1",
    };

    // Editing notes/category without changing amounts or accounts must produce zero deltas
    const noChangePlan = createEmptyBalanceDeltaPlan();
    collectTransactionBalanceDeltas(lookup, existingRent, -1, noChangePlan);
    collectTransactionBalanceDeltas(lookup, existingRent, 1, noChangePlan);
    expect(noChangePlan.cardDeltas.size).toBe(0);
    expect(noChangePlan.debitDeltas.size).toBe(0);

    // Changing fee/amount or moving destination computes exact net deltas
    const editedRent = {
      ...existingRent,
      amount: 2687.5,
      baseRentAmount: 2600,
    };
    const diffPlan = createEmptyBalanceDeltaPlan();
    collectTransactionBalanceDeltas(lookup, existingRent, -1, diffPlan);
    collectTransactionBalanceDeltas(lookup, editedRent, 1, diffPlan);
    expect(diffPlan.cardDeltas.get("CC1")).toBe(100);
    expect(diffPlan.debitDeltas.get("ACC1")).toEqual({
      balance: 100,
      inflow: 100,
      outflow: 0,
    });
  });

  it("handles variable last EMI, recurring EMI day of month, and end date estimates", () => {
    expect(formatOrdinalDay(1)).toBe("1st");
    expect(formatOrdinalDay(2)).toBe("2nd");
    expect(formatOrdinalDay(3)).toBe("3rd");
    expect(formatOrdinalDay(5)).toBe("5th");
    expect(formatOrdinalDay(11)).toBe("11th");
    expect(formatOrdinalDay(21)).toBe("21st");

    const scheduleLoan = {
      monthly_emi: 1804,
      last_emi_amount: 1793,
      remaining_installments: 12,
      emi_day: 5,
      next_emi_date: "2027-01-05",
      status: "ACTIVE" as const,
    };

    expect(getEffectiveEmiDay(scheduleLoan)).toBe(5);
    expect(getEffectiveEmiDay({ emi_day: 0 })).toBe(0);
    expect(getCurrentLoanEmiAmount(scheduleLoan)).toBe(1804);
    expect(getLoanRemainingTotal(scheduleLoan)).toBe(11 * 1804 + 1793);

    // Final installment switches cleanly to last_emi_amount
    const finalLoan = { ...scheduleLoan, remaining_installments: 1 };
    expect(getCurrentLoanEmiAmount(finalLoan)).toBe(1793);
    expect(getLoanRemainingTotal(finalLoan)).toBe(1793);

    // Anchoring to emi_day keeps every month on the 5th and recovers month-end 31st after Feb
    expect(advanceMonthlyDateWithDay("2027-01-05", 5, 1)).toBe("2027-02-05");
    expect(advanceMonthlyDateWithDay("2026-02-28", 31, 1)).toBe("2026-03-31");
    expect(estimateLoanEndDate("2027-01-05", 12, 5)).toBe("2027-12-05");

    // Validates tenure vs start/next EMI date & end date span
    expect(
      validateLoanScheduleDates({
        nextEmiDate: "2027-01-05",
        endDate: "2027-10-05",
        tenureMonths: 10,
        emiDay: 5,
      }).valid
    ).toBe(true);

    const mismatch = validateLoanScheduleDates({
      nextEmiDate: "2027-01-05",
      endDate: "2027-12-05",
      tenureMonths: 10,
      emiDay: 5,
    });
    expect(mismatch.valid).toBe(false);
    expect(mismatch.reason).toBe("MONTHS_MISMATCH");
    expect(mismatch.spanMonths).toBe(12);
    expect(mismatch.expectedEndDate).toBe("2027-10-05");
    expect(mismatch.suggestedTotalTenure).toBe(12);

    const ongoingFullSpan = validateLoanScheduleDates({
      nextEmiDate: "2026-08-05",
      endDate: "2027-05-05",
      tenureMonths: 10,
      paidInstallments: 4,
      emiDay: 5,
    });
    expect(ongoingFullSpan.valid).toBe(false);
    expect(ongoingFullSpan.suggestedNextEmiDate).toBe("2026-12-05");

    // Matches once Next EMI Date points to next unpaid installment (Dec 2026 -> May 2027 = 6 remaining)
    expect(
      validateLoanScheduleDates({
        nextEmiDate: "2026-12-05",
        endDate: "2027-05-05",
        tenureMonths: 10,
        paidInstallments: 4,
        emiDay: 5,
      }).valid
    ).toBe(true);

    // Supports optional dates when omitted and catches end date before start
    expect(
      validateLoanScheduleDates({
        nextEmiDate: "",
        endDate: "",
        tenureMonths: 10,
      }).valid
    ).toBe(true);
    expect(
      validateLoanScheduleDates({
        nextEmiDate: "2027-05-05",
        endDate: "2027-04-05",
        tenureMonths: 10,
      }).reason
    ).toBe("END_BEFORE_START");
  });

  it("auto-calculates reducing-balance interest rate from loan EMIs", () => {
    // 100,000 principal at 12% p.a. for 12 months => EMI ~8884.88
    expect(
      calculateLoanInterestRatePct({
        principal: 100000,
        tenureMonths: 12,
        monthlyEmi: 8884.88,
      })
    ).toBeCloseTo(12, 1);

    // Zero interest (No-Cost EMI)
    expect(
      calculateLoanInterestRatePct({
        principal: 12000,
        tenureMonths: 12,
        monthlyEmi: 1000,
      })
    ).toBe(0);

    // Supports variable last EMI (1804 start/regular, 1793 final, 20000 principal, 12 months)
    const rateWithLast = calculateLoanInterestRatePct({
      principal: 20000,
      tenureMonths: 12,
      monthlyEmi: 1804,
      lastEmi: 1793,
    });
    expect(rateWithLast).not.toBeNull();
    expect(rateWithLast!).toBeGreaterThan(14);
    expect(rateWithLast!).toBeLessThan(16);

    // Incomplete or total < principal returns null
    expect(
      calculateLoanInterestRatePct({
        principal: 0,
        tenureMonths: 12,
        monthlyEmi: 1804,
      })
    ).toBeNull();
    expect(
      calculateLoanInterestRatePct({
        principal: 25000,
        tenureMonths: 12,
        monthlyEmi: 1804,
      })
    ).toBeNull();
  });
});
