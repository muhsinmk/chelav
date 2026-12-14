import { formatPaymentModeLabel } from "@/lib/finance-logic";
import type {
  PaymentMode,
  Transaction,
  TransactionType,
} from "@/types/finance";

export interface OfflineTransactionPayload {
  date: string;
  type: TransactionType;
  category: string;
  amount: number;
  base_rent_amount: number;
  platform_fee: number;
  bank_fee_gst: number;
  rent_platform: string;
  payment_mode: PaymentMode;
  account_id: string;
  account_name: string;
  to_account_id: string;
  to_account_name: string;
  tags: string;
  notes: string;
}

export interface QueuedTransactionItem {
  clientRequestId: string;
  userEmail: string;
  payload: OfflineTransactionPayload;
  status: "PENDING" | "SYNCING" | "FAILED";
  createdAt: string;
  retryCount: number;
  lastError?: string;
}

export interface OfflineMetaAccountOption {
  id: string;
  label: string;
  isPrimary?: boolean;
}

export interface OfflineMetaProfile {
  userEmail: string;
  updatedAt: string;
  creditCards: OfflineMetaAccountOption[];
  debitAccounts: OfflineMetaAccountOption[];
  categories: {
    EXPENSE: string[];
    INCOME: string[];
    TRANSFER: string[];
  };
}

interface StoredOfflineMetaRecord extends OfflineMetaProfile {
  key: "active_profile";
}

const DB_NAME = "chelav_offline_v1";
const DB_VERSION = 2;
const STORE_OUTBOX = "tx_outbox";
const STORE_META = "offline_meta";
const ACTIVE_META_KEY = "active_profile" as const;

// Fallback in-memory queue when IndexedDB is unavailable (private modes / SSR tests)
const memoryFallback = new Map<string, QueuedTransactionItem>();
let memoryMetaFallback: StoredOfflineMetaRecord | null = null;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function createClientRequestId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `REQ_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== "undefined";
}

function openOutboxDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        const store = db.createObjectStore(STORE_OUTBOX, {
          keyPath: "clientRequestId",
        });
        store.createIndex("userEmail", "userEmail", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, {
          keyPath: "key",
        });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error("Failed to open offline queue database"));
  });
}

export async function listOfflineTransactions(
  userEmail: string
): Promise<QueuedTransactionItem[]> {
  const email = normalizeEmail(userEmail);
  if (!email) return [];

  if (!hasIndexedDb()) {
    return Array.from(memoryFallback.values())
      .filter((item) => item.userEmail === email)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  try {
    const db = await openOutboxDb();
    return await new Promise<QueuedTransactionItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_OUTBOX, "readonly");
      const store = tx.objectStore(STORE_OUTBOX);
      const index = store.index("userEmail");
      const req = index.getAll(email);
      req.onsuccess = () => {
        const items = (req.result as QueuedTransactionItem[]) ?? [];
        items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        resolve(items);
      };
      req.onerror = () =>
        reject(req.error ?? new Error("Failed to read offline queue"));
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return Array.from(memoryFallback.values())
      .filter((item) => item.userEmail === email)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
}

export async function putOfflineTransaction(
  item: QueuedTransactionItem
): Promise<void> {
  const normalized: QueuedTransactionItem = {
    ...item,
    userEmail: normalizeEmail(item.userEmail),
  };
  if (!normalized.userEmail) return;

  memoryFallback.set(normalized.clientRequestId, normalized);

  if (!hasIndexedDb()) return;
  try {
    const db = await openOutboxDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_OUTBOX, "readwrite");
      tx.objectStore(STORE_OUTBOX).put(normalized);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("Failed to write offline queue"));
      };
    });
  } catch {
    // Fallback map already holds the record for this session
  }
}

export async function removeOfflineTransactions(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  for (const id of ids) {
    memoryFallback.delete(id);
  }
  if (!hasIndexedDb()) return;

  try {
    const db = await openOutboxDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_OUTBOX, "readwrite");
      const store = tx.objectStore(STORE_OUTBOX);
      for (const id of ids) {
        store.delete(id);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("Failed to delete offline queue items"));
      };
    });
  } catch {
    // Best-effort cleanup
  }
}

export async function clearOfflineOutboxForUser(
  userEmail: string
): Promise<void> {
  const email = normalizeEmail(userEmail);
  if (!email) return;

  for (const [id, item] of memoryFallback.entries()) {
    if (item.userEmail === email) {
      memoryFallback.delete(id);
    }
  }

  const items = await listOfflineTransactions(email);
  if (items.length > 0) {
    await removeOfflineTransactions(items.map((i) => i.clientRequestId));
  }
}

export async function getOfflineMetaProfile(): Promise<OfflineMetaProfile | null> {
  if (!hasIndexedDb()) {
    return memoryMetaFallback;
  }

  try {
    const db = await openOutboxDb();
    return await new Promise<OfflineMetaProfile | null>((resolve, reject) => {
      const tx = db.transaction(STORE_META, "readonly");
      const req = tx.objectStore(STORE_META).get(ACTIVE_META_KEY);
      req.onsuccess = () => {
        const rec = (req.result as StoredOfflineMetaRecord | undefined) ?? null;
        resolve(rec);
      };
      req.onerror = () =>
        reject(req.error ?? new Error("Failed to read offline metadata"));
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return memoryMetaFallback;
  }
}

export async function saveOfflineMetaProfile(
  profile: OfflineMetaProfile
): Promise<void> {
  const email = normalizeEmail(profile.userEmail);
  if (!email) return;

  const record: StoredOfflineMetaRecord = {
    key: ACTIVE_META_KEY,
    userEmail: email,
    updatedAt: profile.updatedAt || new Date().toISOString(),
    creditCards: profile.creditCards.map((c) => ({
      id: c.id,
      label: c.label,
      isPrimary: Boolean(c.isPrimary),
    })),
    debitAccounts: profile.debitAccounts.map((a) => ({
      id: a.id,
      label: a.label,
      isPrimary: Boolean(a.isPrimary),
    })),
    categories: {
      EXPENSE: Array.from(new Set(profile.categories.EXPENSE.filter(Boolean))),
      INCOME: Array.from(new Set(profile.categories.INCOME.filter(Boolean))),
      TRANSFER: Array.from(
        new Set(profile.categories.TRANSFER.filter(Boolean))
      ),
    },
  };

  memoryMetaFallback = record;
  if (!hasIndexedDb()) return;

  try {
    const db = await openOutboxDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, "readwrite");
      tx.objectStore(STORE_META).put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("Failed to save offline metadata"));
      };
    });
  } catch {
    // Fallback already holds metadata in memory
  }
}

export async function clearOfflineMetaProfile(
  userEmail?: string
): Promise<void> {
  const email = userEmail ? normalizeEmail(userEmail) : "";
  if (
    memoryMetaFallback &&
    (!email || memoryMetaFallback.userEmail === email)
  ) {
    memoryMetaFallback = null;
  }

  if (!hasIndexedDb()) return;

  try {
    const existing = email ? await getOfflineMetaProfile() : null;
    if (email && existing && existing.userEmail !== email) {
      return;
    }

    const db = await openOutboxDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, "readwrite");
      tx.objectStore(STORE_META).delete(ACTIVE_META_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("Failed to clear offline metadata"));
      };
    });
  } catch {
    // Best-effort cleanup
  }
}

export function queuedItemToDisplayTransaction(
  item: QueuedTransactionItem,
  accountLabelLookup?: (accountId: string) => string
): Transaction {
  const p = item.payload;
  const resolvedSrc =
    (p.account_id ? accountLabelLookup?.(p.account_id) : "") ||
    p.account_name ||
    (p.payment_mode === "CASH"
      ? "Cash In Hand"
      : formatPaymentModeLabel(p.payment_mode));
  const resolvedDest = p.to_account_id
    ? accountLabelLookup?.(p.to_account_id) || p.to_account_name
    : "";

  return {
    id: `PENDING_${item.clientRequestId}`,
    date: p.date,
    type: p.type,
    category:
      p.type === "RENT"
        ? "Rent"
        : p.type === "TRANSFER"
          ? p.category || "Transfer"
          : p.category,
    amount: p.amount,
    base_rent_amount: p.base_rent_amount,
    platform_fee: p.platform_fee,
    bank_fee_gst: p.bank_fee_gst,
    rent_platform: p.rent_platform,
    payment_mode: p.payment_mode,
    account_id: p.account_id,
    account_name:
      (p.type === "TRANSFER" || p.type === "RENT") &&
      resolvedSrc &&
      resolvedDest
        ? `${resolvedSrc} → ${resolvedDest}`
        : resolvedSrc,
    tags: p.tags,
    notes: p.notes,
    created_at: item.createdAt,
    to_account_id: p.to_account_id,
    to_account_name: resolvedDest,
    client_request_id: item.clientRequestId,
    pending_sync: true,
    pending_status: item.status,
    pending_error: item.lastError,
  };
}

export function mergeTransactionsWithPending(
  serverTransactions: Transaction[],
  pendingItems: QueuedTransactionItem[],
  accountLabelLookup?: (accountId: string) => string
): Transaction[] {
  if (pendingItems.length === 0) return serverTransactions;

  const syncedReqIds = new Set(
    serverTransactions
      .map((t) => t.client_request_id)
      .filter((id): id is string => Boolean(id))
  );

  const pendingDisplay = pendingItems
    .filter((item) => !syncedReqIds.has(item.clientRequestId))
    .map((item) => queuedItemToDisplayTransaction(item, accountLabelLookup));

  if (pendingDisplay.length === 0) return serverTransactions;

  return [...pendingDisplay, ...serverTransactions].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      (b.created_at || "").localeCompare(a.created_at || "")
  );
}
