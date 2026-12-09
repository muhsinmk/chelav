import crypto from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { creditCards, db } from "@/db";
import { diffDaysFromToday, getNextDueDate } from "@/lib/finance-logic";
import { formatCurrency, todayISO } from "@/lib/utils";

export const runtime = "nodejs";

interface ReminderCardItem {
  cardName: string;
  issuer: string;
  last4: string;
  usedAmount: number;
  dueDateLabel: string;
  daysLeft: 1 | 3;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isAuthorizedCronRequest(request: Request, secret: string): boolean {
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(header, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function getTimezoneRefDate(): Date {
  const [y, m, d] = todayISO().split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatDueDateDisplay(date: Date): string {
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function buildReminderHtml(
  items: ReminderCardItem[],
  windowLabel: string
): string {
  const rows = items
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 12px;border:1px solid #e2e8f0;">${escapeHtml(item.cardName)}${item.last4 ? ` (••${escapeHtml(item.last4)})` : ""}</td>
        <td style="padding:10px 12px;border:1px solid #e2e8f0;">${escapeHtml(item.issuer)}</td>
        <td style="padding:10px 12px;border:1px solid #e2e8f0;">${escapeHtml(item.dueDateLabel)}</td>
        <td style="padding:10px 12px;border:1px solid #e2e8f0;font-weight:600;">${escapeHtml(formatCurrency(item.usedAmount))}</td>
      </tr>`
    )
    .join("");

  return `
    <div style="font-family:Inter,Arial,sans-serif;color:#0f172a;max-width:600px;">
      <h2 style="margin:0 0 8px;">Upcoming Credit Card Bill Reminder (${escapeHtml(windowLabel)})</h2>
      <p style="color:#475569;font-size:14px;margin:0 0 14px;">
        The following active credit card balance(s) are due in <strong>${escapeHtml(windowLabel)}</strong>:
      </p>
      <table style="border-collapse:collapse;width:100%;font-size:14px;">
        <thead>
          <tr style="background:#f8fafc;text-align:left;">
            <th style="padding:10px 12px;border:1px solid #e2e8f0;">Card</th>
            <th style="padding:10px 12px;border:1px solid #e2e8f0;">Issuer</th>
            <th style="padding:10px 12px;border:1px solid #e2e8f0;">Due Date</th>
            <th style="padding:10px 12px;border:1px solid #e2e8f0;">Amount Due</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="color:#64748b;font-size:12px;margin-top:16px;">
        Sent automatically by Chelav on Neon Postgres.
      </p>
    </div>
  `;
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured" },
      { status: 500 }
    );
  }

  if (!isAuthorizedCronRequest(request, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.replace(/\s+/g, "");
  if (!smtpUser || !smtpPass) {
    return NextResponse.json(
      { error: "SMTP_USER or SMTP_PASS is not configured" },
      { status: 500 }
    );
  }

  try {
    const activeCards = await db
      .select()
      .from(creditCards)
      .where(
        and(eq(creditCards.status, "ACTIVE"), gt(creditCards.usedAmount, 0))
      );

    const refDate = getTimezoneRefDate();
    const byUser = new Map<
      string,
      { dueIn3Days: ReminderCardItem[]; dueIn1Day: ReminderCardItem[] }
    >();

    for (const card of activeCards) {
      if (card.dueDate < 1 || card.dueDate > 31) continue;
      const nextDue = getNextDueDate(card.dueDate, refDate);
      const daysLeft = diffDaysFromToday(nextDue, refDate);
      if (daysLeft !== 1 && daysLeft !== 3) continue;

      const email = card.userEmail.trim().toLowerCase();
      if (!email) continue;

      const bucket = byUser.get(email) ?? { dueIn3Days: [], dueIn1Day: [] };
      const item: ReminderCardItem = {
        cardName: card.cardName,
        issuer: card.issuer,
        last4: card.last4,
        usedAmount: card.usedAmount,
        dueDateLabel: formatDueDateDisplay(nextDue),
        daysLeft,
      };

      if (daysLeft === 3) bucket.dueIn3Days.push(item);
      else bucket.dueIn1Day.push(item);

      byUser.set(email, bucket);
    }

    if (byUser.size === 0) {
      return NextResponse.json({
        ok: true,
        usersNotified: 0,
        emailsSent: 0,
      });
    }

    const smtpHost = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
    const parsedPort = Number(process.env.SMTP_PORT || 465);
    const smtpPort = Number.isFinite(parsedPort) ? parsedPort : 465;
    const fromEmail = process.env.SMTP_FROM?.trim() || `Chelav <${smtpUser}>`;

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    const sendOps: Promise<unknown>[] = [];
    for (const [email, bucket] of byUser.entries()) {
      if (bucket.dueIn3Days.length > 0) {
        sendOps.push(
          transporter.sendMail({
            from: fromEmail,
            to: email,
            subject: `[Chelav] Reminder: ${bucket.dueIn3Days.length} Card Bill(s) Due in 3 Days`,
            html: buildReminderHtml(bucket.dueIn3Days, "3 days"),
          })
        );
      }
      if (bucket.dueIn1Day.length > 0) {
        sendOps.push(
          transporter.sendMail({
            from: fromEmail,
            to: email,
            subject: `[Chelav] URGENT: ${bucket.dueIn1Day.length} Card Bill(s) Due Tomorrow`,
            html: buildReminderHtml(bucket.dueIn1Day, "1 day"),
          })
        );
      }
    }

    await Promise.all(sendOps);

    return NextResponse.json({
      ok: true,
      usersNotified: byUser.size,
      emailsSent: sendOps.length,
    });
  } catch (err) {
    console.error("[Cron:due-reminders]", err);
    return NextResponse.json(
      { error: "Failed to process due reminders" },
      { status: 500 }
    );
  }
}
