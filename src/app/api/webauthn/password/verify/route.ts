import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyUserAppPassword } from "@/lib/data";
import {
  checkPasswordVerifyRateLimit,
  clearPasswordVerifyFailures,
  recordPasswordVerifyFailure,
} from "@/lib/webauthn-crypto";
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

  const limit = checkPasswordVerifyRateLimit(auth.email);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many incorrect attempts. Try again in ${limit.retryAfterSeconds}s or use Google re-authentication.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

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
      const failure = recordPasswordVerifyFailure(auth.email);
      if (failure.locked) {
        return NextResponse.json(
          {
            error: `Too many incorrect attempts. Locked for ${Math.ceil(failure.retryAfterSeconds / 60)} minute(s).`,
          },
          {
            status: 429,
            headers: { "Retry-After": String(failure.retryAfterSeconds) },
          }
        );
      }
      return NextResponse.json(
        { error: "Incorrect password or PIN." },
        { status: 401 }
      );
    }

    clearPasswordVerifyFailures(auth.email);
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
