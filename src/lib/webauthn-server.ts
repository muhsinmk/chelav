import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getWebAuthnStateForUser } from "@/lib/data";
import {
  CHALLENGE_TTL_MS,
  resolveWebAuthnRpConfig,
  signUnlockToken,
  verifyUnlockToken,
  WEBAUTHN_CHALLENGE_COOKIE,
  WEBAUTHN_UNLOCK_COOKIE,
  type IdleTimeoutMinutes,
} from "@/lib/webauthn-crypto";

export async function requireUserEmail(): Promise<{
  email: string;
  name: string;
  oauthAt?: number;
}> {
  const session = await requireAuth();
  const email = session.user?.email?.trim().toLowerCase();
  if (!email) {
    throw new Error("UNAUTHORIZED");
  }
  const oauthAt = (session as typeof session & { oauthAt?: number }).oauthAt;
  return {
    email,
    name: session.user?.name?.trim() || email,
    oauthAt: typeof oauthAt === "number" ? oauthAt : undefined,
  };
}

export async function getApiAuthContext(): Promise<{
  email: string;
  name: string;
  oauthAt?: number;
} | null> {
  try {
    return await requireUserEmail();
  } catch {
    return null;
  }
}

export function unauthorizedJson() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function getRequestOrigin(request: Request): string | null {
  const originHeader = request.headers.get("origin");
  if (originHeader) return originHeader;
  try {
    return new URL(request.url).origin;
  } catch {
    return null;
  }
}

export function isSecureRequest(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto");
  if (proto === "https") return true;
  if (proto === "http") return false;
  const origin = getRequestOrigin(request);
  if (origin?.startsWith("https://")) return true;
  if (origin?.startsWith("http://")) return false;
  return process.env.VERCEL === "1";
}

export function getRpConfigForRequest(request: Request) {
  return resolveWebAuthnRpConfig(getRequestOrigin(request));
}

export function attachChallengeCookie(
  response: NextResponse,
  token: string,
  secure: boolean
) {
  response.cookies.set(WEBAUTHN_CHALLENGE_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: Math.floor(CHALLENGE_TTL_MS / 1000),
  });
}

export function clearChallengeCookie(response: NextResponse, secure: boolean) {
  response.cookies.set(WEBAUTHN_CHALLENGE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
  });
}

export function getUnlockTtlMs(idleTimeoutMinutes: IdleTimeoutMinutes): number {
  if (idleTimeoutMinutes === 0) {
    // Session-scoped unlock: omits maxAge so cookie clears on app/browser close,
    // while keeping background app switches unlocked for up to 12 hours.
    return 12 * 60 * 60 * 1000;
  }
  return idleTimeoutMinutes * 60 * 1000;
}

export function attachUnlockCookie(
  response: NextResponse,
  userEmail: string,
  idleTimeoutMinutes: IdleTimeoutMinutes,
  secure: boolean
): number {
  const ttlMs = getUnlockTtlMs(idleTimeoutMinutes);
  const token = signUnlockToken(userEmail, ttlMs);
  response.cookies.set(WEBAUTHN_UNLOCK_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    ...(idleTimeoutMinutes === 0 ? {} : { maxAge: Math.floor(ttlMs / 1000) }),
  });
  return Date.now() + ttlMs;
}

export function clearUnlockCookie(response: NextResponse, secure: boolean) {
  response.cookies.set(WEBAUTHN_UNLOCK_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
  });
}

export async function readChallengeCookie(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(WEBAUTHN_CHALLENGE_COOKIE)?.value;
}

export async function readUnlockStatus(userEmail: string): Promise<{
  unlocked: boolean;
  unlockExpiresAt: number | null;
}> {
  const store = await cookies();
  const raw = store.get(WEBAUTHN_UNLOCK_COOKIE)?.value;
  const payload = verifyUnlockToken(raw, userEmail);
  if (!payload) {
    return { unlocked: false, unlockExpiresAt: null };
  }
  return { unlocked: true, unlockExpiresAt: payload.exp };
}

/**
 * Enforces that existing App Lock protection cannot be altered, disabled,
 * or supplemented with new passkeys while the session is currently locked.
 */
export async function requireAppUnlockedIfEnabled(
  userEmail: string,
  preloadedState?: Awaited<ReturnType<typeof getWebAuthnStateForUser>>
): Promise<NextResponse | null> {
  const state = preloadedState ?? (await getWebAuthnStateForUser(userEmail));
  const anyEnabled =
    (state.settings.biometric_enabled && state.credentials.length > 0) ||
    (state.settings.password_enabled && state.settings.has_password);
  if (!anyEnabled) return null;

  const unlock = await readUnlockStatus(userEmail);
  if (!unlock.unlocked) {
    return NextResponse.json(
      {
        error: "App lock is active. Unlock before modifying security settings.",
      },
      { status: 423 }
    );
  }
  return null;
}
