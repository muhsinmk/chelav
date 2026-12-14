"use client";

import { sanitizeFormulaCell } from "@/lib/auth-utils";
import type { PeriodReportSummary } from "@/lib/finance-logic";
import { formatCurrency } from "@/lib/utils";
import type { Transaction } from "@/types/finance";

export function exportTransactionsToCSV(
  transactions: Transaction[],
  filename = "chelav-transactions.csv"
) {
  const headers = [
    "ID",
    "Date",
    "Type",
    "Category",
    "Amount",
    "Base Rent",
    "Platform Fee",
    "Bank Fee + GST",
    "Rent Platform",
    "Payment Mode",
    "Account",
    "Tags",
    "Notes",
  ];

  const escape = (val: string | number) => {
    const s = sanitizeFormulaCell(String(val ?? ""));
    return `"${s.replace(/"/g, '""')}"`;
  };

  const rows = transactions.map((t) =>
    [
      t.id,
      t.date,
      t.type,
      t.category,
      t.amount,
      t.base_rent_amount,
      t.platform_fee,
      t.bank_fee_gst,
      t.rent_platform || "",
      t.payment_mode,
      t.account_name,
      t.tags,
      t.notes,
    ]
      .map(escape)
      .join(",")
  );

  const csvContent = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportCashFlowToCSV(
  transactions: Transaction[],
  filename = "chelav-detailed-cash-flow.csv"
) {
  const escape = (value: string | number) => {
    const safe = sanitizeFormulaCell(String(value ?? ""));
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const rows = transactions.map((tx, index) => {
    const cameIn = tx.type === "INCOME" ? tx.amount : 0;
    const wentOut = tx.type === "EXPENSE" || tx.type === "RENT" ? tx.amount : 0;
    return [
      index + 1,
      tx.date,
      tx.category || "Uncategorized",
      tx.notes || "",
      tx.account_name || "",
      cameIn,
      wentOut,
    ]
      .map(escape)
      .join(",");
  });
  const headers = [
    "S.No",
    "Date",
    "Details",
    "Notes",
    "Account",
    "Came In",
    "Went Out",
  ];
  const blob = new Blob([[headers.join(","), ...rows].join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export interface DebtReportPersonSummary {
  name: string;
  relation: string;
  lentTotal: number;
  borrowedTotal: number;
  settledTotal: number;
  lentRemaining: number;
  borrowedRemaining: number;
}

export async function exportReportToPDF(
  report: PeriodReportSummary,
  debtPeopleSummary: DebtReportPersonSummary[] = []
) {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF();
  doc.setFontSize(18);
  doc.text(`Chelav — ${report.period} Financial Report`, 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(
    `Period: ${report.startDate} to ${report.endDate} | Generated: ${new Date().toLocaleDateString()}`,
    14,
    25
  );

  autoTable(doc, {
    startY: 32,
    head: [["Metric", "Value"]],
    body: [
      ["Total Income", formatCurrency(report.totalIncome)],
      ["Total Outflow", formatCurrency(report.totalOutflow)],
      [
        "Net Savings",
        `${formatCurrency(report.netSavings)} (${report.savingsRatePct.toFixed(1)}%)`,
      ],
      ["Total Rent & Bank Fees", formatCurrency(report.totalRentAndBankFees)],
      ["Cashback / Rewards Saved", formatCurrency(report.totalCashbackSaved)],
      ["Net Effective Outflow", formatCurrency(report.netEffectiveOutflow)],
    ],
    theme: "grid",
    headStyles: { fillColor: [15, 23, 42] },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 90;

  doc.setFontSize(12);
  doc.setTextColor(15);
  doc.text("Transactions", 14, finalY + 10);

  autoTable(doc, {
    startY: finalY + 14,
    head: [["Date", "Type", "Category", "Mode", "Account", "Amount"]],
    body: report.transactions
      .slice(0, 60)
      .map((t) => [
        t.date,
        t.type,
        t.category,
        t.payment_mode,
        t.account_name || "—",
        formatCurrency(t.amount),
      ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  if (debtPeopleSummary.length > 0) {
    const afterTxY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? 140;

    doc.setFontSize(12);
    doc.setTextColor(15);
    doc.text("Personal Debts by Person", 14, afterTxY + 12);

    autoTable(doc, {
      startY: afterTxY + 16,
      head: [
        ["Person", "Details", "Lent", "Borrowed", "Settled", "Net Pending"],
      ],
      body: debtPeopleSummary.map((row) => {
        const net = row.lentRemaining - row.borrowedRemaining;
        return [
          row.name,
          row.relation || "—",
          formatCurrency(row.lentTotal),
          formatCurrency(row.borrowedTotal),
          formatCurrency(row.settledTotal),
          net > 0
            ? `+${formatCurrency(net)} owed`
            : net < 0
              ? `${formatCurrency(Math.abs(net))} you owe`
              : "Settled",
        ];
      }),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [15, 23, 42] },
    });
  }

  doc.save(`chelav-${report.period.toLowerCase()}-report.pdf`);
}
