import "server-only";
import { google, sheets_v4 } from "googleapis";
import { requireAuth } from "@/lib/auth";
import { sanitizeFormulaCell } from "@/lib/auth-utils";
import type {
  Budget,
  CardNetwork,
  CreditCard,
  DebitAccount,
  DebtRecord,
  FinanceSnapshot,
  LoanEmi,
  PaymentMode,
  RewardCashback,
  Subscription,
  Transaction,
  TransactionType,
} from "@/types/finance";

export const SHEET_TABS = {
  TRANSACTIONS: "Transactions",
  CREDIT_CARDS: "Credit_Cards",
  DEBIT_ACCOUNTS: "Debit_Accounts",
  LOANS_EMIS: "Loans_EMIs",
  DEBTS: "Debts",
  SUBSCRIPTIONS: "Subscriptions",
  REWARDS_CASHBACK: "Rewards_Cashback",
  BUDGETS: "Budgets",
} as const;

export const SHEET_HEADERS: Record<string, string[]> = {
  [SHEET_TABS.TRANSACTIONS]: [
    "id",
    "date",
    "type",
    "category",
    "amount",
    "base_rent_amount",
    "platform_fee",
    "bank_fee_gst",
    "payment_mode",
    "account_id",
    "account_name",
    "tags",
    "notes",
    "created_at",
    "to_account_id",
    "to_account_name",
  ],
  [SHEET_TABS.CREDIT_CARDS]: [
    "id",
    "card_name",
    "issuer",
    "last4",
    "credit_limit",
    "used_amount",
    "available_balance",
    "statement_date",
    "due_date",
    "reward_rate_pct",
    "status",
    "updated_at",
    "logo_key",
    "is_primary",
    "card_network",
  ],
  [SHEET_TABS.DEBIT_ACCOUNTS]: [
    "id",
    "account_name",
    "bank_name",
    "account_type",
    "last4",
    "current_balance",
    "total_inflow",
    "total_outflow",
    "updated_at",
    "logo_key",
    "is_primary",
  ],
  [SHEET_TABS.LOANS_EMIS]: [
    "id",
    "loan_name",
    "lender",
    "loan_type",
    "linked_card_id",
    "principal_amount",
    "interest_rate_pct",
    "tenure_months",
    "monthly_emi",
    "paid_installments",
    "remaining_installments",
    "next_emi_date",
    "status",
  ],
  [SHEET_TABS.DEBTS]: [
    "id",
    "person_name",
    "direction",
    "total_amount",
    "settled_amount",
    "remaining_amount",
    "due_date",
    "status",
    "notes",
    "updated_at",
  ],
  [SHEET_TABS.SUBSCRIPTIONS]: [
    "id",
    "service_name",
    "category",
    "amount",
    "billing_cycle",
    "payment_mode",
    "account_id",
    "next_renewal_date",
    "auto_debit",
    "status",
  ],
  [SHEET_TABS.REWARDS_CASHBACK]: [
    "id",
    "date",
    "reward_type",
    "source_brand",
    "transaction_id",
    "card_id",
    "gross_spend",
    "reward_value",
    "net_effective_spend",
    "gift_card_balance",
    "expiry_date",
    "status",
    "notes",
  ],
  [SHEET_TABS.BUDGETS]: ["id", "category", "monthly_limit", "updated_at"],
};

// Short-TTL in-memory cache to stay well under Google Sheets 60 reads/min quota
const CACHE_TTL_MS = 30_000;
let snapshotCache: { data: FinanceSnapshot; expiresAt: number } | null = null;
let structureVerified = false;

export function invalidateFinanceCache() {
  snapshotCache = null;
}

function getSpreadsheetId(): string {
  const raw = process.env.GOOGLE_SHEET_ID?.trim();
  if (!raw) {
    throw new Error("Missing GOOGLE_SHEET_ID environment variable.");
  }
  const urlMatch = raw.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch) {
    return urlMatch[1];
  }
  return raw.split(/[/?#]/)[0];
}

function normalizePrivateKey(rawKey: string): string {
  let key = rawKey.trim().replace(/,$/, "").trim();
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, "\n");
}

function getSheetsClient(): sheets_v4.Sheets {
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const rawKey = process.env.GOOGLE_PRIVATE_KEY;

  if (!clientEmail || !rawKey) {
    throw new Error(
      "Missing GOOGLE_SERVICE_ACCOUNT_EMAIL or GOOGLE_PRIVATE_KEY."
    );
  }

  const privateKey = normalizePrivateKey(rawKey);
  const auth = new google.auth.JWT({
    email: clientEmail,
    key: privateKey,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  return google.sheets({ version: "v4", auth });
}

/**
 * Retries transient Google Sheets API errors (429 Rate Limit, 5xx)
 * using exponential backoff + jitter.
 */
async function withRetry<T>(
  operation: () => Promise<T>,
  label: string,
  maxAttempts = 5
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (err: unknown) {
      lastError = err;
      const status =
        (
          err as {
            code?: number;
            status?: number;
            response?: { status?: number };
          }
        )?.code ??
        (err as { status?: number })?.status ??
        (err as { response?: { status?: number } })?.response?.status;

      const isRetryable =
        status === 429 ||
        status === 500 ||
        status === 502 ||
        status === 503 ||
        status === 504;

      if (!isRetryable || attempt === maxAttempts) {
        const msg =
          err instanceof Error ? err.message : "Unknown Sheets API error";
        console.error(`[Sheets:${label}] Failed (status=${status}): ${msg}`);
        throw err;
      }

      const baseDelayMs = Math.min(1000 * 2 ** (attempt - 1), 16_000);
      const jitterMs = Math.floor(Math.random() * 400);
      const waitMs = baseDelayMs + jitterMs;
      console.warn(
        `[Sheets:${label}] Rate-limited/transient (${status}). Retrying in ${waitMs}ms (attempt ${attempt}/${maxAttempts})...`
      );
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
  throw lastError;
}

const num = (v: unknown, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const str = (v: unknown, fallback = ""): string =>
  v === undefined || v === null ? fallback : String(v);

function rowsToObjects<T>(
  rows: string[][] | undefined,
  mapper: (r: string[]) => T
): T[] {
  if (!rows || rows.length <= 1) return [];
  return rows
    .slice(1)
    .filter((r) => r.length > 0 && r.some((cell) => cell !== ""))
    .map(mapper);
}

export async function ensureSheetStructure(): Promise<void> {
  if (structureVerified) return;

  const sheets = getSheetsClient();
  const spreadsheetId = getSpreadsheetId();

  const meta = await withRetry(
    () =>
      sheets.spreadsheets.get({
        spreadsheetId,
        fields: "sheets.properties.title",
      }),
    "ensureStructure:getMeta"
  );

  const existingTitles = new Set(
    (meta.data.sheets ?? [])
      .map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t))
  );

  const missingTabs = Object.values(SHEET_TABS).filter(
    (tab) => !existingTitles.has(tab)
  );

  if (missingTabs.length > 0) {
    await withRetry(
      () =>
        sheets.spreadsheets.batchUpdate({
          spreadsheetId,
          requestBody: {
            requests: missingTabs.map((title) => ({
              addSheet: { properties: { title } },
            })),
          },
        }),
      "ensureStructure:addSheets"
    );
  }

  const headerRanges = Object.values(SHEET_TABS).map((tab) => `${tab}!1:1`);
  const headerRes = await withRetry(
    () =>
      sheets.spreadsheets.values.batchGet({
        spreadsheetId,
        ranges: headerRanges,
      }),
    "ensureStructure:checkHeaders"
  );

  const valueRanges = headerRes.data.valueRanges ?? [];
  const tabsNeedingHeaders = Object.values(SHEET_TABS).filter((tab, idx) => {
    const firstRow = valueRanges[idx]?.values?.[0];
    return !firstRow || firstRow.length < SHEET_HEADERS[tab].length;
  });

  if (tabsNeedingHeaders.length > 0) {
    await withRetry(
      () =>
        sheets.spreadsheets.values.batchUpdate({
          spreadsheetId,
          requestBody: {
            valueInputOption: "RAW",
            data: tabsNeedingHeaders.map((tab) => ({
              range: `${tab}!A1`,
              values: [SHEET_HEADERS[tab]],
            })),
          },
        }),
      "ensureStructure:writeHeaders"
    );
  }

  structureVerified = true;
}

export async function getFinanceSnapshot(
  forceRefresh = false
): Promise<FinanceSnapshot> {
  await requireAuth();

  if (!forceRefresh && snapshotCache && Date.now() < snapshotCache.expiresAt) {
    return snapshotCache.data;
  }

  await ensureSheetStructure();

  const sheets = getSheetsClient();
  const spreadsheetId = getSpreadsheetId();
  const ranges = Object.values(SHEET_TABS).map((tab) => `${tab}!A:Z`);

  const res = await withRetry(
    () =>
      sheets.spreadsheets.values.batchGet({
        spreadsheetId,
        ranges,
      }),
    "batchGetSnapshot"
  );

  const valueRanges = res.data.valueRanges ?? [];
  const getRows = (idx: number) =>
    (valueRanges[idx]?.values as string[][] | undefined) ?? [];

  const snapshot: FinanceSnapshot = {
    transactions: rowsToObjects<Transaction>(getRows(0), (r) => ({
      id: str(r[0]),
      date: str(r[1]),
      type: str(r[2], "EXPENSE") as TransactionType,
      category: str(r[3], "Other"),
      amount: num(r[4]),
      base_rent_amount: num(r[5]),
      platform_fee: num(r[6]),
      bank_fee_gst: num(r[7]),
      payment_mode: str(r[8], "UPI") as PaymentMode,
      account_id: str(r[9]),
      account_name: str(r[10]),
      tags: str(r[11]),
      notes: str(r[12]),
      created_at: str(r[13]),
      to_account_id: str(r[14]),
      to_account_name: str(r[15]),
    })),
    creditCards: rowsToObjects<CreditCard>(getRows(1), (r) => ({
      id: str(r[0]),
      card_name: str(r[1]),
      issuer: str(r[2]),
      last4: str(r[3]),
      credit_limit: num(r[4]),
      used_amount: num(r[5]),
      available_balance: num(r[6]),
      statement_date: num(r[7], 1),
      due_date: num(r[8], 15),
      reward_rate_pct: num(r[9]),
      status: str(r[10], "ACTIVE") as CreditCard["status"],
      updated_at: str(r[11]),
      logo_key: str(r[12]) || undefined,
      is_primary: str(r[13]).toUpperCase() === "TRUE",
      card_network: (str(r[14]) || undefined) as CardNetwork | undefined,
    })),
    debitAccounts: rowsToObjects<DebitAccount>(getRows(2), (r) => ({
      id: str(r[0]),
      account_name: str(r[1]),
      bank_name: str(r[2]),
      account_type: str(r[3], "SAVINGS") as DebitAccount["account_type"],
      last4: str(r[4]),
      current_balance: num(r[5]),
      total_inflow: num(r[6]),
      total_outflow: num(r[7]),
      updated_at: str(r[8]),
      logo_key: str(r[9]) || undefined,
      is_primary: str(r[10]).toUpperCase() === "TRUE",
    })),
    loans: rowsToObjects<LoanEmi>(getRows(3), (r) => ({
      id: str(r[0]),
      loan_name: str(r[1]),
      lender: str(r[2]),
      loan_type: str(r[3], "PERSONAL_LOAN") as LoanEmi["loan_type"],
      linked_card_id: str(r[4]),
      principal_amount: num(r[5]),
      interest_rate_pct: num(r[6]),
      tenure_months: num(r[7], 12),
      monthly_emi: num(r[8]),
      paid_installments: num(r[9]),
      remaining_installments: num(r[10]),
      next_emi_date: str(r[11]),
      status: str(r[12], "ACTIVE") as LoanEmi["status"],
    })),
    debts: rowsToObjects<DebtRecord>(getRows(4), (r) => ({
      id: str(r[0]),
      person_name: str(r[1]),
      direction: str(r[2], "LENT") as DebtRecord["direction"],
      total_amount: num(r[3]),
      settled_amount: num(r[4]),
      remaining_amount: num(r[5]),
      due_date: str(r[6]),
      status: str(r[7], "OPEN") as DebtRecord["status"],
      notes: str(r[8]),
      updated_at: str(r[9]),
    })),
    subscriptions: rowsToObjects<Subscription>(getRows(5), (r) => ({
      id: str(r[0]),
      service_name: str(r[1]),
      category: str(r[2]),
      amount: num(r[3]),
      billing_cycle: str(r[4], "MONTHLY") as Subscription["billing_cycle"],
      payment_mode: str(r[5], "CREDIT_CARD") as PaymentMode,
      account_id: str(r[6]),
      next_renewal_date: str(r[7]),
      auto_debit: str(r[8]).toUpperCase() === "TRUE",
      status: str(r[9], "ACTIVE") as Subscription["status"],
    })),
    rewards: rowsToObjects<RewardCashback>(getRows(6), (r) => ({
      id: str(r[0]),
      date: str(r[1]),
      reward_type: str(r[2], "CASHBACK") as RewardCashback["reward_type"],
      source_brand: str(r[3]),
      transaction_id: str(r[4]),
      card_id: str(r[5]),
      gross_spend: num(r[6]),
      reward_value: num(r[7]),
      net_effective_spend: num(r[8]),
      gift_card_balance: num(r[9]),
      expiry_date: str(r[10]),
      status: str(r[11], "ACTIVE") as RewardCashback["status"],
      notes: str(r[12]),
    })),
    budgets: rowsToObjects<Budget>(getRows(7), (r) => ({
      id: str(r[0]),
      category: str(r[1]),
      monthly_limit: num(r[2]),
      updated_at: str(r[3]),
    })),
  };

  snapshotCache = {
    data: snapshot,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return snapshot;
}

type CellValue = string | number | boolean;

function serializeRow(values: CellValue[]): (string | number)[] {
  return values.map((v) => {
    if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
    if (typeof v === "string") return sanitizeFormulaCell(v);
    return v;
  });
}

async function findRowIndexById(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  tabName: string,
  id: string,
  label: string
): Promise<number> {
  const colRes = await withRetry(
    () =>
      sheets.spreadsheets.values.get({
        spreadsheetId,
        range: `${tabName}!A:A`,
      }),
    label
  );

  const rows = colRes.data.values ?? [];
  const rowIndex = rows.findIndex((r, idx) => idx > 0 && r[0] === id);
  if (rowIndex === -1) {
    throw new Error(`Record ${id} not found in ${tabName}`);
  }
  return rowIndex;
}

export async function appendSheetRows(
  tabName: string,
  rows: CellValue[][]
): Promise<void> {
  await requireAuth();
  if (rows.length === 0) return;
  await ensureSheetStructure();
  const sheets = getSheetsClient();
  const spreadsheetId = getSpreadsheetId();

  await withRetry(
    () =>
      sheets.spreadsheets.values.append({
        spreadsheetId,
        range: `${tabName}!A:Z`,
        valueInputOption: "USER_ENTERED",
        insertDataOption: "INSERT_ROWS",
        requestBody: {
          values: rows.map(serializeRow),
        },
      }),
    `append:${tabName}`
  );

  invalidateFinanceCache();
}

export async function appendSheetRow(
  tabName: string,
  values: CellValue[]
): Promise<void> {
  await appendSheetRows(tabName, [values]);
}

export async function updateSheetRowById(
  tabName: string,
  id: string,
  values: CellValue[]
): Promise<void> {
  await requireAuth();
  await ensureSheetStructure();
  const sheets = getSheetsClient();
  const spreadsheetId = getSpreadsheetId();

  const rowIndex = await findRowIndexById(
    sheets,
    spreadsheetId,
    tabName,
    id,
    `findRow:${tabName}`
  );

  const sheetRowNumber = rowIndex + 1; // 1-indexed
  await withRetry(
    () =>
      sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `${tabName}!A${sheetRowNumber}:Z${sheetRowNumber}`,
        valueInputOption: "USER_ENTERED",
        requestBody: {
          values: [serializeRow(values)],
        },
      }),
    `update:${tabName}`
  );

  invalidateFinanceCache();
}

export async function deleteSheetRowById(
  tabName: string,
  id: string
): Promise<void> {
  await requireAuth();
  await ensureSheetStructure();
  const sheets = getSheetsClient();
  const spreadsheetId = getSpreadsheetId();

  const meta = await withRetry(
    () =>
      sheets.spreadsheets.get({
        spreadsheetId,
        fields: "sheets.properties",
      }),
    `getMeta:${tabName}`
  );

  const sheetProp = meta.data.sheets?.find(
    (s) => s.properties?.title === tabName
  )?.properties;

  if (sheetProp?.sheetId === undefined || sheetProp.sheetId === null) {
    throw new Error(`Tab ${tabName} not found`);
  }

  const rowIndex = await findRowIndexById(
    sheets,
    spreadsheetId,
    tabName,
    id,
    `findDeleteRow:${tabName}`
  );

  await withRetry(
    () =>
      sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [
            {
              deleteDimension: {
                range: {
                  sheetId: sheetProp.sheetId,
                  dimension: "ROWS",
                  startIndex: rowIndex,
                  endIndex: rowIndex + 1,
                },
              },
            },
          ],
        },
      }),
    `delete:${tabName}`
  );

  invalidateFinanceCache();
}
