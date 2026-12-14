import { beforeEach, describe, expect, it } from "vitest";
import {
  clearOfflineMetaProfile,
  clearOfflineOutboxForUser,
  createClientRequestId,
  getOfflineMetaProfile,
  listOfflineTransactions,
  mergeTransactionsWithPending,
  type OfflineTransactionPayload,
  putOfflineTransaction,
  removeOfflineTransactions,
  saveOfflineMetaProfile,
} from "@/lib/offline-queue";
import type { Transaction } from "@/types/finance";

const samplePayload: OfflineTransactionPayload = {
  date: "2026-12-14",
  type: "EXPENSE",
  category: "Food & Dining",
  amount: 240,
  base_rent_amount: 0,
  platform_fee: 0,
  bank_fee_gst: 0,
  rent_platform: "",
  payment_mode: "UPI",
  account_id: "ACC1",
  account_name: "",
  to_account_id: "",
  to_account_name: "",
  tags: "lunch",
  notes: "Coffee & snacks",
};

describe("offline-queue", () => {
  beforeEach(async () => {
    await clearOfflineOutboxForUser("user-a@example.com");
    await clearOfflineOutboxForUser("user-b@example.com");
    await clearOfflineMetaProfile();
  });

  it("generates valid idempotency keys matching server schema", () => {
    for (let i = 0; i < 5; i++) {
      const id = createClientRequestId();
      expect(id.length).toBeGreaterThan(8);
      expect(id.length).toBeLessThanOrEqual(80);
      expect(/^[A-Za-z0-9_-]+$/.test(id)).toBe(true);
    }
  });

  it("isolates queued items per user email and removes synced IDs cleanly", async () => {
    await putOfflineTransaction({
      clientRequestId: "req-a1",
      userEmail: "User-A@Example.com",
      payload: samplePayload,
      status: "PENDING",
      createdAt: "2026-12-14T10:00:00.000Z",
      retryCount: 0,
    });
    await putOfflineTransaction({
      clientRequestId: "req-b1",
      userEmail: "user-b@example.com",
      payload: { ...samplePayload, amount: 500 },
      status: "PENDING",
      createdAt: "2026-12-14T10:01:00.000Z",
      retryCount: 0,
    });

    const userA = await listOfflineTransactions("user-a@example.com");
    const userB = await listOfflineTransactions("user-b@example.com");
    expect(userA.map((i) => i.clientRequestId)).toEqual(["req-a1"]);
    expect(userB.map((i) => i.clientRequestId)).toEqual(["req-b1"]);

    await removeOfflineTransactions(["req-a1"]);
    expect(await listOfflineTransactions("user-a@example.com")).toEqual([]);
    expect(
      (await listOfflineTransactions("user-b@example.com")).map(
        (i) => i.clientRequestId
      )
    ).toEqual(["req-b1"]);
  });

  it("merges pending transactions cleanly and deduplicates already-synced client_request_id rows", () => {
    const serverRows: Transaction[] = [
      {
        id: "TX_SYNCED_1",
        date: "2026-12-14",
        type: "EXPENSE",
        category: "Food & Dining",
        amount: 240,
        base_rent_amount: 0,
        platform_fee: 0,
        bank_fee_gst: 0,
        payment_mode: "UPI",
        account_id: "ACC1",
        account_name: "Federal Savings (••1234)",
        tags: "lunch",
        notes: "Coffee & snacks",
        created_at: "2026-12-14T09:00:00.000Z",
        client_request_id: "req-already-synced",
      },
    ];

    const merged = mergeTransactionsWithPending(
      serverRows,
      [
        {
          clientRequestId: "req-already-synced",
          userEmail: "user-a@example.com",
          payload: samplePayload,
          status: "PENDING",
          createdAt: "2026-12-14T09:00:00.000Z",
          retryCount: 0,
        },
        {
          clientRequestId: "req-still-pending",
          userEmail: "user-a@example.com",
          payload: { ...samplePayload, amount: 99, notes: "Bus ticket" },
          status: "PENDING",
          createdAt: "2026-12-14T11:00:00.000Z",
          retryCount: 0,
        },
      ],
      (id) => (id === "ACC1" ? "Federal Savings (••1234)" : "")
    );

    expect(merged).toHaveLength(2);
    expect(merged[0].pending_sync).toBe(true);
    expect(merged[0].client_request_id).toBe("req-still-pending");
    expect(merged[0].account_name).toBe("Federal Savings (••1234)");
    expect(merged[1].id).toBe("TX_SYNCED_1");
  });

  it("saves and clears write-only offline metadata scoped by user email", async () => {
    await saveOfflineMetaProfile({
      userEmail: "User-A@Example.com",
      updatedAt: "2026-12-14T12:00:00.000Z",
      creditCards: [{ id: "CC1", label: "OneCard (••1111)", isPrimary: true }],
      debitAccounts: [
        { id: "DA1", label: "Federal Bank (••2222)", isPrimary: true },
      ],
      categories: {
        EXPENSE: ["Food & Dining", "Food & Dining", "Travel & Fuel"],
        INCOME: ["Salary"],
        TRANSFER: ["Self Transfer"],
      },
    });

    const loaded = await getOfflineMetaProfile();
    expect(loaded?.userEmail).toBe("user-a@example.com");
    expect(loaded?.categories.EXPENSE).toEqual([
      "Food & Dining",
      "Travel & Fuel",
    ]);
    expect(loaded?.creditCards[0]?.isPrimary).toBe(true);

    // Clearing a different user's email must not wipe User-A's profile
    await clearOfflineMetaProfile("other@example.com");
    expect((await getOfflineMetaProfile())?.userEmail).toBe(
      "user-a@example.com"
    );

    // Clearing User-A's email wipes the profile cleanly
    await clearOfflineMetaProfile("user-a@example.com");
    expect(await getOfflineMetaProfile()).toBeNull();
  });
});
