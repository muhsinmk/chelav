import { NextResponse } from "next/server";
import {
  clearUnlockCookie,
  getApiAuthContext,
  isSecureRequest,
  unauthorizedJson,
} from "@/lib/webauthn-server";

export async function POST(request: Request) {
  const auth = await getApiAuthContext();
  if (!auth) return unauthorizedJson();

  const res = NextResponse.json({ ok: true });
  clearUnlockCookie(res, isSecureRequest(request));
  return res;
}
