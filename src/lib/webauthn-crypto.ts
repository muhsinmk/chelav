import crypto from "node:crypto";
import { hasValidAuthSecret } from "./auth-utils";

export const WEBAUTHN_CHALLENGE_COOKIE = "chelav_webauthn_challenge";
export const WEBAUTHN_UNLOCK_COOKIE = "chelav_biometric_unlock";
export const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const IDLE_TIMEOUT_OPTIONS = [0, 1, 5, 15] as const;
export type IdleTimeoutMinutes = (typeof IDLE_TIMEOUT_OPTIONS)[number];

export interface WebAuthnRpConfig {
  rpName: string;
  rpID: string;
  expectedOrigins: string[];
}

export interface ChallengePayload {
  jti: string;
  userEmail: string;
  challenge: string;
  type: "register" | "auth";
  exp: number;
}

export interface UnlockTokenPayload {
  userEmail: string;
  iat: number;
  exp: number;
}

// Bounded in-memory replay protection for single-use challenge JTIs within the 5m TTL
const usedChallengeJtis = new Map<string, number>();
const MAX_TRACKED_JTIS = 500;

function pruneUsedJtis(now: number) {
  for (const [jti, exp] of usedChallengeJtis.entries()) {
    if (exp <= now) {
      usedChallengeJtis.delete(jti);
    }
  }
  while (usedChallengeJtis.size > MAX_TRACKED_JTIS) {
    const oldestKey = usedChallengeJtis.keys().next().value;
    if (!oldestKey) break;
    usedChallengeJtis.delete(oldestKey);
  }
}

function getAuthSecretOrThrow(): string {
  const secret = process.env.NEXTAUTH_SECRET?.trim();
  if (!hasValidAuthSecret(secret)) {
    throw new Error("Invalid or missing NEXTAUTH_SECRET");
  }
  return secret!;
}

function deriveKey(purpose: string): Buffer {
  const secret = getAuthSecretOrThrow();
  return crypto.createHash("sha256").update(`${purpose}:${secret}`).digest();
}

export function normalizeIdleTimeoutMinutes(
  value: unknown
): IdleTimeoutMinutes {
  const parsed = Number(value);
  if (parsed === 0 || parsed === 1 || parsed === 5 || parsed === 15) {
    return parsed;
  }
  return 5;
}

export function resolveWebAuthnRpConfig(
  requestOrigin?: string | null
): WebAuthnRpConfig {
  const configuredOriginsRaw =
    process.env.RP_ORIGIN?.trim() ||
    process.env.NEXTAUTH_URL?.trim() ||
    (process.env.VERCEL_URL?.trim()
      ? `https://${process.env.VERCEL_URL.trim()}`
      : "");

  const configuredOrigins = configuredOriginsRaw
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean)
    .map((o) => {
      try {
        return new URL(o).origin;
      } catch {
        return null;
      }
    })
    .filter((o): o is string => Boolean(o));

  const fallbackOrigin = "http://localhost:3000";
  const primaryOrigin = configuredOrigins[0] || fallbackOrigin;

  const expectedOrigins = new Set<string>(
    configuredOrigins.length > 0 ? configuredOrigins : [fallbackOrigin]
  );

  // Allow localhost / 127.0.0.1 in non-production dev when hitting a different local port
  if (requestOrigin && process.env.NODE_ENV !== "production") {
    try {
      const parsed = new URL(requestOrigin);
      if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
        expectedOrigins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed request origin
    }
  }

  let rpID = process.env.RP_ID?.trim();
  if (!rpID) {
    try {
      rpID = new URL(primaryOrigin).hostname;
    } catch {
      rpID = "localhost";
    }
  }

  return {
    rpName: "Chelav",
    rpID,
    expectedOrigins: Array.from(expectedOrigins),
  };
}

export function sealChallengeToken(
  payload: Omit<ChallengePayload, "jti" | "exp">,
  now = Date.now()
): string {
  const key = deriveKey("chelav-webauthn-challenge-v1");
  const iv = crypto.randomBytes(12);
  const fullPayload: ChallengePayload = {
    ...payload,
    jti: crypto.randomUUID(),
    exp: now + CHALLENGE_TTL_MS,
  };

  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(fullPayload), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    iv.toString("base64url"),
    encrypted.toString("base64url"),
    tag.toString("base64url"),
  ].join(".");
}

export function consumeChallengeToken(
  token: string | undefined | null,
  expectedType: ChallengePayload["type"],
  expectedUserEmail: string,
  now = Date.now()
): ChallengePayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const [ivB64, encB64, tagB64] = parts;
    const iv = Buffer.from(ivB64, "base64url");
    const encrypted = Buffer.from(encB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    if (iv.length !== 12 || tag.length !== 16) return null;

    const key = deriveKey("chelav-webauthn-challenge-v1");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString("utf8");

    const parsed = JSON.parse(decrypted) as Partial<ChallengePayload>;
    if (
      typeof parsed.jti !== "string" ||
      typeof parsed.userEmail !== "string" ||
      typeof parsed.challenge !== "string" ||
      (parsed.type !== "register" && parsed.type !== "auth") ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    if (parsed.type !== expectedType) return null;
    if (
      parsed.userEmail.trim().toLowerCase() !==
      expectedUserEmail.trim().toLowerCase()
    ) {
      return null;
    }
    if (now > parsed.exp) return null;

    pruneUsedJtis(now);
    if (usedChallengeJtis.has(parsed.jti)) {
      return null;
    }
    usedChallengeJtis.set(parsed.jti, parsed.exp);

    return parsed as ChallengePayload;
  } catch {
    return null;
  }
}

export function signUnlockToken(
  userEmail: string,
  ttlMs: number,
  now = Date.now()
): string {
  const key = deriveKey("chelav-webauthn-unlock-v1");
  const payload: UnlockTokenPayload = {
    userEmail: userEmail.trim().toLowerCase(),
    iat: now,
    exp: now + Math.max(ttlMs, 60_000),
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto.createHmac("sha256", key).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyUnlockToken(
  token: string | undefined | null,
  expectedUserEmail: string,
  now = Date.now()
): UnlockTokenPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  try {
    const [body, sig] = parts;
    const key = deriveKey("chelav-webauthn-unlock-v1");
    const expectedSig = crypto
      .createHmac("sha256", key)
      .update(body)
      .digest("base64url");

    const sigBuf = Buffer.from(sig, "utf8");
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    if (
      sigBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as Partial<UnlockTokenPayload>;

    if (
      typeof parsed.userEmail !== "string" ||
      typeof parsed.iat !== "number" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    if (
      parsed.userEmail.trim().toLowerCase() !==
      expectedUserEmail.trim().toLowerCase()
    ) {
      return null;
    }
    if (now > parsed.exp) return null;

    return parsed as UnlockTokenPayload;
  } catch {
    return null;
  }
}

export function encodePublicKeyHex(publicKey: Uint8Array): string {
  return Buffer.from(publicKey).toString("hex");
}

export function decodePublicKeyHex(hex: string): Uint8Array<ArrayBuffer> {
  const buf = Buffer.from(hex, "hex");
  const ab = new ArrayBuffer(buf.length);
  const view = new Uint8Array(ab);
  view.set(buf);
  return view;
}

export function parseDeviceNameFromUserAgent(
  userAgent?: string | null
): string {
  const ua = userAgent ?? "";
  let os = "Device";
  if (/iPhone/i.test(ua)) os = "iPhone";
  else if (/iPad/i.test(ua)) os = "iPad";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "Mac";
  else if (/Windows/i.test(ua)) os = "Windows PC";
  else if (/Linux/i.test(ua)) os = "Linux";

  let browser = "";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/CriOS|Chrome/i.test(ua)) browser = "Chrome";
  else if (/FxiOS|Firefox/i.test(ua)) browser = "Firefox";
  else if (/Safari/i.test(ua)) browser = "Safari";

  return browser ? `${os} · ${browser}` : os;
}
