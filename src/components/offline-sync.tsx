"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Loader2,
  RefreshCw,
  Trash2,
  WifiOff,
} from "lucide-react";
import {
  clearOfflineMetaProfile,
  clearOfflineOutboxForUser,
  createClientRequestId,
  listOfflineTransactions,
  mergeTransactionsWithPending,
  type OfflineTransactionPayload,
  putOfflineTransaction,
  type QueuedTransactionItem,
  removeOfflineTransactions,
} from "@/lib/offline-queue";
import type { CreditCard, DebitAccount, Transaction } from "@/types/finance";
import { useOnlineStatus } from "./pwa-register";
import { isOfflineNow } from "./ui/save-status";

const FAST_SYNC_TIMEOUT_MS = 2500;
const MAX_BATCH_SIZE = 50;

export interface SaveTransactionOutcome {
  mode: "SYNCED" | "QUEUED";
  clientRequestId: string;
  transactionId?: string;
}

interface SyncApiItemResult {
  clientRequestId: string;
  id?: string;
  status: "SYNCED" | "DUPLICATE" | "FAILED";
  error?: string;
}

interface OfflineSyncContextValue {
  pendingItems: QueuedTransactionItem[];
  isSyncing: boolean;
  syncAuthRequired: boolean;
  syncNotice: string | null;
  saveOrQueueTransaction: (
    payload: OfflineTransactionPayload
  ) => Promise<SaveTransactionOutcome>;
  flushQueue: (options?: { includeFailed?: boolean }) => Promise<void>;
  discardPendingItem: (clientRequestId: string) => Promise<void>;
  clearUserOutbox: () => Promise<void>;
}

const OfflineSyncContext = createContext<OfflineSyncContextValue | null>(null);

const NOOP_SYNC_CTX: OfflineSyncContextValue = {
  pendingItems: [],
  isSyncing: false,
  syncAuthRequired: false,
  syncNotice: null,
  saveOrQueueTransaction: async () => {
    throw new Error("OfflineSyncProvider is not mounted");
  },
  flushQueue: async () => {},
  discardPendingItem: async () => {},
  clearUserOutbox: async () => {},
};

export function useOfflineSync(): OfflineSyncContextValue {
  return useContext(OfflineSyncContext) ?? NOOP_SYNC_CTX;
}

export function useMergedPendingTransactions(
  serverTransactions: Transaction[],
  creditCards: CreditCard[],
  debitAccounts: DebitAccount[]
): Transaction[] {
  const { pendingItems } = useOfflineSync();

  return useMemo(() => {
    if (pendingItems.length === 0) return serverTransactions;
    const labelMap = new Map<string, string>();
    for (const c of creditCards) {
      labelMap.set(
        c.id,
        c.last4 ? `${c.card_name} (••${c.last4})` : c.card_name
      );
    }
    for (const a of debitAccounts) {
      labelMap.set(
        a.id,
        a.last4 ? `${a.account_name} (••${a.last4})` : a.account_name
      );
    }
    return mergeTransactionsWithPending(
      serverTransactions,
      pendingItems,
      (id) => labelMap.get(id) ?? ""
    );
  }, [serverTransactions, pendingItems, creditCards, debitAccounts]);
}

export function OfflineSyncProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { data: session } = useSession();
  const userEmail = (session?.user?.email || "").trim().toLowerCase();

  const [pendingItems, setPendingItems] = useState<QueuedTransactionItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncAuthRequired, setSyncAuthRequired] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const flushLockRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushQueueRef = useRef<
    (options?: { includeFailed?: boolean }) => Promise<void>
  >(async () => {});

  const showNotice = useCallback((msg: string) => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    setSyncNotice(msg);
    noticeTimerRef.current = setTimeout(() => {
      setSyncNotice(null);
    }, 3500);
  }, []);

  const reloadPending = useCallback(async (email: string) => {
    if (!email) {
      setPendingItems([]);
      return [];
    }
    const items = await listOfflineTransactions(email);
    setPendingItems(items);
    return items;
  }, []);

  const scheduleRetry = useCallback((delayMs: number) => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = setTimeout(() => {
      if (!isOfflineNow()) {
        void flushQueueRef.current({ includeFailed: false });
      }
    }, delayMs);
  }, []);

  const flushQueue = useCallback(
    async (options?: { includeFailed?: boolean }) => {
      if (!userEmail || flushLockRef.current || isOfflineNow()) return;

      const currentItems = await listOfflineTransactions(userEmail);
      const targets = currentItems
        .filter((item) =>
          options?.includeFailed
            ? item.status === "PENDING" || item.status === "FAILED"
            : item.status === "PENDING"
        )
        .slice(0, MAX_BATCH_SIZE);

      if (targets.length === 0) return;

      flushLockRef.current = true;
      setIsSyncing(true);
      setSyncAuthRequired(false);

      try {
        const res = await fetch("/api/transactions/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: targets.map((t) => ({
              clientRequestId: t.clientRequestId,
              payload: t.payload,
            })),
          }),
        });

        if (res.status === 401) {
          setSyncAuthRequired(true);
          return;
        }

        if (!res.ok) {
          throw new Error(`Sync failed with HTTP ${res.status}`);
        }

        const json = (await res.json()) as { results?: SyncApiItemResult[] };
        const results = json.results ?? [];
        const byReqId = new Map(results.map((r) => [r.clientRequestId, r]));

        const toRemove: string[] = [];
        let syncedCount = 0;

        for (const item of targets) {
          const outcome = byReqId.get(item.clientRequestId);
          if (!outcome) continue;

          if (outcome.status === "SYNCED" || outcome.status === "DUPLICATE") {
            toRemove.push(item.clientRequestId);
            if (outcome.status === "SYNCED") syncedCount++;
          } else if (outcome.status === "FAILED") {
            await putOfflineTransaction({
              ...item,
              status: "FAILED",
              retryCount: item.retryCount + 1,
              lastError: outcome.error || "Could not validate entry",
            });
          }
        }

        if (toRemove.length > 0) {
          await removeOfflineTransactions(toRemove);
        }

        const remaining = await reloadPending(userEmail);
        if (syncedCount > 0) {
          showNotice(
            `Synced ${syncedCount} offline transaction${syncedCount === 1 ? "" : "s"}`
          );
          router.refresh();
        }

        if (remaining.some((r) => r.status === "PENDING") && !isOfflineNow()) {
          scheduleRetry(4000);
        }
      } catch {
        const maxRetry = Math.max(...targets.map((t) => t.retryCount), 0);
        for (const item of targets) {
          await putOfflineTransaction({
            ...item,
            status: "PENDING",
            retryCount: item.retryCount + 1,
          });
        }
        await reloadPending(userEmail);
        if (!isOfflineNow() && maxRetry < 4) {
          scheduleRetry(Math.min(60_000, 5000 * Math.pow(2, maxRetry)));
        }
      } finally {
        flushLockRef.current = false;
        setIsSyncing(false);
      }
    },
    [userEmail, reloadPending, router, scheduleRetry, showNotice]
  );

  useEffect(() => {
    flushQueueRef.current = flushQueue;
  }, [flushQueue]);

  // Load persisted outbox on user sign-in / change and flush immediately if online
  useEffect(() => {
    let cancelled = false;
    async function init() {
      if (!userEmail) {
        setPendingItems([]);
        return;
      }
      const items = await listOfflineTransactions(userEmail);
      if (cancelled) return;
      setPendingItems(items);
      if (items.some((i) => i.status === "PENDING") && !isOfflineNow()) {
        void flushQueueRef.current({ includeFailed: false });
      }
    }
    void init();

    return () => {
      cancelled = true;
    };
  }, [userEmail]);

  // Event-driven auto-sync on connectivity return & app focus (zero polling)
  useEffect(() => {
    if (!userEmail) return;

    const onOnline = () => {
      void flushQueueRef.current({ includeFailed: false });
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible" && !isOfflineNow()) {
        void flushQueueRef.current({ includeFailed: false });
      }
    };

    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, [userEmail]);

  const saveOrQueueTransaction = useCallback(
    async (
      payload: OfflineTransactionPayload
    ): Promise<SaveTransactionOutcome> => {
      if (!userEmail) {
        throw new Error("You must be signed in to record a transaction.");
      }

      const clientRequestId = createClientRequestId();
      const createdAt = new Date().toISOString();

      const enqueueLocal = async (
        status: QueuedTransactionItem["status"],
        lastError?: string
      ) => {
        await putOfflineTransaction({
          clientRequestId,
          userEmail,
          payload,
          status,
          createdAt,
          retryCount: 0,
          lastError,
        });
        await reloadPending(userEmail);
      };

      if (isOfflineNow()) {
        await enqueueLocal("PENDING");
        return { mode: "QUEUED", clientRequestId };
      }

      const syncPromise = fetch("/api/transactions/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [{ clientRequestId, payload }],
        }),
      });

      let slowTimer: ReturnType<typeof setTimeout> | null = null;
      const slowTimeout = new Promise<"SLOW">((resolve) => {
        slowTimer = setTimeout(() => resolve("SLOW"), FAST_SYNC_TIMEOUT_MS);
      });

      const raceResult = await Promise.race([
        syncPromise
          .then((res) => ({ kind: "RES" as const, res }))
          .catch(() => ({ kind: "NET_ERR" as const })),
        slowTimeout,
      ]);

      if (slowTimer) clearTimeout(slowTimer);

      if (raceResult === "SLOW") {
        // Network is congested: persist locally immediately so user isn't blocked,
        // and let the in-flight request reconcile cleanly when it finishes.
        await enqueueLocal("SYNCING");

        void syncPromise
          .then(async (res) => {
            if (res.status === 401) {
              setSyncAuthRequired(true);
              await enqueueLocal("PENDING");
              return;
            }
            if (!res.ok) {
              await enqueueLocal("PENDING");
              return;
            }
            const json = (await res.json()) as {
              results?: SyncApiItemResult[];
            };
            const itemRes = json.results?.[0];
            if (
              itemRes?.status === "SYNCED" ||
              itemRes?.status === "DUPLICATE"
            ) {
              await removeOfflineTransactions([clientRequestId]);
              await reloadPending(userEmail);
              showNotice("Synced queued transaction to database");
              router.refresh();
            } else if (itemRes?.status === "FAILED") {
              await enqueueLocal("FAILED", itemRes.error);
            } else {
              await enqueueLocal("PENDING");
            }
          })
          .catch(async () => {
            await enqueueLocal("PENDING");
          });

        return { mode: "QUEUED", clientRequestId };
      }

      if (raceResult.kind === "NET_ERR") {
        await enqueueLocal("PENDING");
        return { mode: "QUEUED", clientRequestId };
      }

      const { res } = raceResult;
      if (res.status === 401) {
        setSyncAuthRequired(true);
        await enqueueLocal("PENDING");
        return { mode: "QUEUED", clientRequestId };
      }

      if (!res.ok) {
        if (res.status >= 500) {
          await enqueueLocal("PENDING");
          return { mode: "QUEUED", clientRequestId };
        }
        const errJson = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(errJson?.error || "Failed to save transaction.");
      }

      const json = (await res.json()) as { results?: SyncApiItemResult[] };
      const outcome = json.results?.[0];
      if (outcome?.status === "FAILED") {
        throw new Error(outcome.error || "Invalid transaction details.");
      }

      router.refresh();
      return {
        mode: "SYNCED",
        clientRequestId,
        transactionId: outcome?.id,
      };
    },
    [userEmail, reloadPending, router, showNotice]
  );

  const discardPendingItem = useCallback(
    async (clientRequestId: string) => {
      await removeOfflineTransactions([clientRequestId]);
      if (userEmail) await reloadPending(userEmail);
    },
    [userEmail, reloadPending]
  );

  const clearUserOutbox = useCallback(async () => {
    if (!userEmail) return;
    await Promise.all([
      clearOfflineOutboxForUser(userEmail),
      clearOfflineMetaProfile(userEmail),
    ]);
    setPendingItems([]);
    setSyncAuthRequired(false);
  }, [userEmail]);

  return (
    <OfflineSyncContext.Provider
      value={{
        pendingItems,
        isSyncing,
        syncAuthRequired,
        syncNotice,
        saveOrQueueTransaction,
        flushQueue,
        discardPendingItem,
        clearUserOutbox,
      }}
    >
      {children}
    </OfflineSyncContext.Provider>
  );
}

export function ConnectionSyncBanner() {
  const online = useOnlineStatus();
  const {
    pendingItems,
    isSyncing,
    syncAuthRequired,
    syncNotice,
    flushQueue,
    discardPendingItem,
  } = useOfflineSync();

  const pendingCount = pendingItems.length;
  const failedItems = pendingItems.filter((i) => i.status === "FAILED");

  if (online && pendingCount === 0 && !syncAuthRequired && !syncNotice) {
    return null;
  }

  if (online && pendingCount === 0 && syncNotice) {
    return (
      <div className="flex items-center justify-center gap-2 border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>{syncNotice}</span>
      </div>
    );
  }

  return (
    <div className="border-b border-amber-500/30 bg-amber-500/10 pb-2 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))] text-xs text-amber-700 dark:text-amber-300">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 font-medium">
          {!online ? (
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
          ) : isSyncing ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          ) : failedItems.length > 0 || syncAuthRequired ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
          ) : (
            <CloudOff className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="truncate">
            {!online
              ? pendingCount > 0
                ? `Offline · ${pendingCount} expense${pendingCount === 1 ? "" : "s"} queued locally — will auto-sync when online`
                : "You are offline · New expenses save locally and sync when back online"
              : syncAuthRequired && pendingCount > 0
                ? `Session expired · Sign in again to sync ${pendingCount} queued item${pendingCount === 1 ? "" : "s"}`
                : isSyncing
                  ? `Syncing ${pendingCount} queued transaction${pendingCount === 1 ? "" : "s"}...`
                  : failedItems.length > 0
                    ? `${failedItems.length} queued transaction${failedItems.length === 1 ? "" : "s"} need attention${failedItems[0]?.lastError ? ` (${failedItems[0].lastError})` : ""}`
                    : `${pendingCount} queued transaction${pendingCount === 1 ? "" : "s"} waiting to sync`}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {online && pendingCount > 0 && !isSyncing && (
            <button
              type="button"
              onClick={() => void flushQueue({ includeFailed: true })}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-background/70 px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-background"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Sync now</span>
            </button>
          )}
          {failedItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                for (const f of failedItems) {
                  void discardPendingItem(f.clientRequestId);
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
            >
              <Trash2 className="h-3 w-3" />
              <span>Discard failed</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
