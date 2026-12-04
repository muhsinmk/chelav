/**
 * FinLedger — Automated Financial Due Date Email Reminders
 * Paste into: Google Sheet -> Extensions -> Apps Script
 * Trigger: Time-driven -> Day timer -> Every day between 8am and 9am
 */

const HARDCODED_REMINDER_EMAIL = ""; // Optional: set "you@gmail.com" explicitly
const CURRENCY_SYMBOL = "₹";

function resolveRecipientEmail_() {
  if (HARDCODED_REMINDER_EMAIL) return HARDCODED_REMINDER_EMAIL;
  const active = Session.getActiveUser().getEmail();
  if (active) return active;
  const effective = Session.getEffectiveUser().getEmail();
  if (effective) return effective;
  const owner = SpreadsheetApp.getActiveSpreadsheet().getOwner();
  return owner ? owner.getEmail() : "";
}

function sendCreditCardDueReminders() {
  sendDailyFinanceReminders();
}

function sendDailyFinanceReminders() {
  const recipient = resolveRecipientEmail_();
  if (!recipient) {
    Logger.log(
      "Unable to resolve recipient email. Set HARDCODED_REMINDER_EMAIL."
    );
    return;
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const today = new Date();
  const todayStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );

  const alerts3Days = [];
  const alerts1Day = [];

  collectCardAlerts_(ss, todayStart, alerts3Days, alerts1Day);
  collectDatedObligationAlerts_(
    ss,
    "Loans_EMIs",
    "loan_name",
    "lender",
    "monthly_emi",
    "next_emi_date",
    "EMI",
    todayStart,
    alerts3Days,
    alerts1Day
  );
  collectDatedObligationAlerts_(
    ss,
    "Subscriptions",
    "service_name",
    "category",
    "amount",
    "next_renewal_date",
    "Subscription",
    todayStart,
    alerts3Days,
    alerts1Day
  );

  if (alerts3Days.length > 0) {
    sendReminderEmail_(
      recipient,
      `[FinLedger] Reminder: ${alerts3Days.length} Payment(s) Due in 3 Days`,
      "3 days",
      alerts3Days
    );
  }

  if (alerts1Day.length > 0) {
    sendReminderEmail_(
      recipient,
      `[FinLedger] URGENT: ${alerts1Day.length} Payment(s) Due Tomorrow`,
      "1 day",
      alerts1Day
    );
  }
}

function collectCardAlerts_(ss, todayStart, alerts3Days, alerts1Day) {
  const sheet = ss.getSheetByName("Credit_Cards");
  if (!sheet) return;

  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return;

  const headers = data[0];
  const col = (name) => headers.indexOf(name);

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const status = String(row[col("status")] || "").toUpperCase();
    const usedAmount = Number(row[col("used_amount")] || 0);
    const dueDay = Number(row[col("due_date")] || 0);

    if (status !== "ACTIVE" || usedAmount <= 0 || dueDay < 1 || dueDay > 31) {
      continue;
    }

    const nextDue = getNextDueDate_(dueDay, todayStart);
    const diffDays = Math.round(
      (nextDue.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24)
    );

    const item = {
      label: `${row[col("card_name")]} (••${row[col("last4")]})`,
      kind: `Card · ${row[col("issuer")]}`,
      dueDateStr: Utilities.formatDate(
        nextDue,
        Session.getScriptTimeZone(),
        "dd MMM yyyy"
      ),
      amount: usedAmount,
    };

    if (diffDays === 3) alerts3Days.push(item);
    else if (diffDays === 1) alerts1Day.push(item);
  }
}

function collectDatedObligationAlerts_(
  ss,
  sheetName,
  nameCol,
  subCol,
  amountCol,
  dateCol,
  kindLabel,
  todayStart,
  alerts3Days,
  alerts1Day
) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return;

  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return;

  const headers = data[0];
  const col = (name) => headers.indexOf(name);

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const status = String(row[col("status")] || "").toUpperCase();
    const amount = Number(row[col(amountCol)] || 0);
    const rawDate = row[col(dateCol)];

    if (status !== "ACTIVE" || amount <= 0 || !rawDate) continue;

    const parsed =
      rawDate instanceof Date ? rawDate : new Date(String(rawDate));
    if (Number.isNaN(parsed.getTime())) continue;

    const targetStart = new Date(
      parsed.getFullYear(),
      parsed.getMonth(),
      parsed.getDate()
    );
    const diffDays = Math.round(
      (targetStart.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24)
    );

    const item = {
      label: String(row[col(nameCol)] || ""),
      kind: `${kindLabel} · ${row[col(subCol)] || ""}`,
      dueDateStr: Utilities.formatDate(
        targetStart,
        Session.getScriptTimeZone(),
        "dd MMM yyyy"
      ),
      amount: amount,
    };

    if (diffDays === 3) alerts3Days.push(item);
    else if (diffDays === 1) alerts1Day.push(item);
  }
}

function getNextDueDate_(dueDay, todayStart) {
  const year = todayStart.getFullYear();
  const month = todayStart.getMonth();
  const daysInThisMonth = new Date(year, month + 1, 0).getDate();
  let candidate = new Date(year, month, Math.min(dueDay, daysInThisMonth));

  if (candidate < todayStart) {
    const nextMonth = month + 1;
    const nextYear = year + Math.floor(nextMonth / 12);
    const normMonth = nextMonth % 12;
    const daysInNextMonth = new Date(nextYear, normMonth + 1, 0).getDate();
    candidate = new Date(
      nextYear,
      normMonth,
      Math.min(dueDay, daysInNextMonth)
    );
  }
  return candidate;
}

function escapeHtml_(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sendReminderEmail_(recipient, subject, windowLabel, items) {
  const rowsHtml = items
    .map(
      (c) =>
        `<tr>
          <td style="padding:8px;border:1px solid #e2e8f0;">${escapeHtml_(c.label)}</td>
          <td style="padding:8px;border:1px solid #e2e8f0;">${escapeHtml_(c.kind)}</td>
          <td style="padding:8px;border:1px solid #e2e8f0;">${escapeHtml_(c.dueDateStr)}</td>
          <td style="padding:8px;border:1px solid #e2e8f0;font-weight:bold;">${CURRENCY_SYMBOL}${Number(c.amount || 0).toLocaleString("en-IN")}</td>
        </tr>`
    )
    .join("");

  const htmlBody = `
    <div style="font-family:Inter,Arial,sans-serif;color:#0f172a;max-width:600px;">
      <h2 style="margin-bottom:8px;">Upcoming Payment Reminder (${windowLabel} left)</h2>
      <p style="color:#475569;font-size:14px;">The following payment(s) are due in <strong>${windowLabel}</strong>:</p>
      <table style="border-collapse:collapse;width:100%;font-size:14px;margin-top:12px;">
        <thead>
          <tr style="background:#f8fafc;text-align:left;">
            <th style="padding:8px;border:1px solid #e2e8f0;">Item</th>
            <th style="padding:8px;border:1px solid #e2e8f0;">Type</th>
            <th style="padding:8px;border:1px solid #e2e8f0;">Due Date</th>
            <th style="padding:8px;border:1px solid #e2e8f0;">Amount</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <p style="color:#64748b;font-size:12px;margin-top:16px;">Sent automatically by FinLedger Apps Script.</p>
    </div>
  `;

  MailApp.sendEmail({
    to: recipient,
    subject: subject,
    htmlBody: htmlBody,
  });
}
