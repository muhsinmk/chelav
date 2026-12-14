import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { userCacheTag } from "@/lib/cache-tags";
import {
  syncBatchRequestSchema,
  syncTransactionBatchForUser,
} from "@/lib/transaction-sync-server";
import { getApiAuthContext, unauthorizedJson } from "@/lib/webauthn-server";

export async function POST(req: Request) {
  const auth = await getApiAuthContext();
  if (!auth) return unauthorizedJson();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  const parsed = syncBatchRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid sync batch request" },
      { status: 400 }
    );
  }

  try {
    const { results, changedScopes } = await syncTransactionBatchForUser(
      auth.email,
      parsed.data.items
    );

    for (const scope of changedScopes) {
      revalidateTag(userCacheTag(auth.email, scope), { expire: 0 });
    }

    return NextResponse.json({ ok: true, results });
  } catch (err) {
    console.error("[transactions/sync] failed:", err);
    return NextResponse.json(
      { error: "Failed to sync transactions" },
      { status: 500 }
    );
  }
}
