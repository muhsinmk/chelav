import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyUserAppPassword } from "@/lib/data";
import {
  attachUnlockCookie,
  getApiAuthContext,
  getUnlockTtlMs,
  isSecureRequest,
  unauthorizedJson,
} from "@/lib/webauthn-server";

const verifyPasswordSchema = z.object({
  password: z.string().min(1).max(64),
});

export async function POST(request: Request) {
  const auth = await getApiAuthContext();
  if (!auth) return unauthorizedJson();

  let password: string;
  try {
    const body = await request.json();
    password = verifyPasswordSchema.parse(body).password;
  } catch {
    return NextResponse.json(
      { error: "Please enter your password or PIN." },
      { status: 400 }
    );
  }

  try {
    const result = await verifyUserAppPassword(auth.email, password);
    if (!result.verified) {
      return NextResponse.json(
        { error: "Incorrect password or PIN." },
        { status: 401 }
      );
    }

    const secure = isSecureRequest(request);
    const unlockExpiresAt =
      Date.now() + getUnlockTtlMs(result.idleTimeoutMinutes);
    const res = NextResponse.json({ ok: true, unlockExpiresAt });
    attachUnlockCookie(res, auth.email, result.idleTimeoutMinutes, secure);
    return res;
  } catch (err) {
    console.error("[WebAuthn:password:verify]", err);
    return NextResponse.json(
      { error: "Password verification failed." },
      { status: 500 }
    );
  }
}
