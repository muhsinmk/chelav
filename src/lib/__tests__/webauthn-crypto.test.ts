import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CHALLENGE_TTL_MS,
  checkPasswordVerifyRateLimit,
  clearPasswordVerifyFailures,
  consumeChallengeToken,
  decodePublicKeyHex,
  encodePublicKeyHex,
  hashAppLockPassword,
  isRecentOAuthTimestamp,
  normalizeIdleTimeoutMinutes,
  parseDeviceNameFromUserAgent,
  PASSWORD_VERIFY_LOCKOUT_MS,
  PASSWORD_VERIFY_MAX_FAILURES,
  RECENT_OAUTH_RECOVERY_WINDOW_MS,
  recordPasswordVerifyFailure,
  resolveWebAuthnRpConfig,
  sealChallengeToken,
  signUnlockToken,
  validateBiometricBackupPinPolicy,
  verifyAppLockPassword,
  verifyUnlockToken,
} from "@/lib/webauthn-crypto";

describe("webauthn-crypto", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.NEXTAUTH_SECRET =
      "test-secret-with-at-least-32-characters-long";
    process.env.NEXTAUTH_URL = "https://chelav.example.com";
    delete process.env.RP_ID;
    delete process.env.RP_ORIGIN;
    delete process.env.VERCEL_URL;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("derives RP_ID and RP_ORIGIN from env vars safely", () => {
    const cfg = resolveWebAuthnRpConfig("https://evil.example.com");
    expect(cfg.rpID).toBe("chelav.example.com");
    expect(cfg.expectedOrigins).toEqual(["https://chelav.example.com"]);

    process.env.RP_ID = "app.chelav.example.com";
    process.env.RP_ORIGIN =
      "https://app.chelav.example.com,https://chelav.example.com";
    const explicit = resolveWebAuthnRpConfig();
    expect(explicit.rpID).toBe("app.chelav.example.com");
    expect(explicit.expectedOrigins).toEqual([
      "https://app.chelav.example.com",
      "https://chelav.example.com",
    ]);
  });

  it("uses localhost rpID in non-production and supports Vercel deployment origins", () => {
    process.env.NEXTAUTH_URL = "https://chelav-app.vercel.app";
    process.env.VERCEL_URL = "chelav-preview-123.vercel.app";

    const localCfg = resolveWebAuthnRpConfig("http://localhost:3000");
    expect(localCfg.rpID).toBe("localhost");
    expect(localCfg.expectedOrigins).toContain("http://localhost:3000");

    const previewCfg = resolveWebAuthnRpConfig(
      "https://chelav-preview-123.vercel.app"
    );
    expect(previewCfg.rpID).toBe("chelav-preview-123.vercel.app");
    expect(previewCfg.expectedOrigins).toContain(
      "https://chelav-preview-123.vercel.app"
    );
  });

  it("seals and consumes single-use challenges with replay & user-scope protection", () => {
    const now = 1_700_000_000_000;
    const token = sealChallengeToken(
      {
        userEmail: "Owner@Gmail.com",
        challenge: "abc123challenge",
        type: "register",
      },
      now
    );

    // Wrong user email rejected
    expect(
      consumeChallengeToken(token, "register", "other@gmail.com", now + 1000)
    ).toBeNull();

    // Wrong type rejected
    expect(
      consumeChallengeToken(token, "auth", "owner@gmail.com", now + 1000)
    ).toBeNull();

    // Expired token rejected
    expect(
      consumeChallengeToken(
        token,
        "register",
        "owner@gmail.com",
        now + CHALLENGE_TTL_MS + 1
      )
    ).toBeNull();

    // Tampered token rejected
    const parts = token.split(".");
    const tampered = `${parts[0]}.${parts[1].slice(0, -2)}AA.${parts[2]}`;
    expect(
      consumeChallengeToken(tampered, "register", "owner@gmail.com", now + 1000)
    ).toBeNull();

    // Valid consumption succeeds once
    const consumed = consumeChallengeToken(
      token,
      "register",
      "owner@gmail.com",
      now + 1000
    );
    expect(consumed?.challenge).toBe("abc123challenge");

    // Replay of the exact same single-use token fails
    expect(
      consumeChallengeToken(token, "register", "owner@gmail.com", now + 2000)
    ).toBeNull();
  });

  it("signs and verifies biometric unlock tokens with HMAC integrity and expiry", () => {
    const now = 1_700_000_000_000;
    const token = signUnlockToken("owner@gmail.com", 5 * 60_000, now);

    const verified = verifyUnlockToken(token, "OWNER@gmail.com", now + 60_000);
    expect(verified?.userEmail).toBe("owner@gmail.com");

    expect(
      verifyUnlockToken(token, "attacker@gmail.com", now + 60_000)
    ).toBeNull();
    expect(
      verifyUnlockToken(token, "owner@gmail.com", now + 5 * 60_000 + 1)
    ).toBeNull();
    expect(
      verifyUnlockToken(`${token}tampered`, "owner@gmail.com", now + 1000)
    ).toBeNull();
  });

  it("losslessly encodes and decodes public keys as hex", () => {
    const bytes = new Uint8Array([1, 2, 3, 255, 0, 128]);
    const hex = encodePublicKeyHex(bytes);
    const roundTripped = decodePublicKeyHex(hex);
    expect(Array.from(roundTripped)).toEqual(Array.from(bytes));
  });

  it("normalizes idle timeout options and detects friendly device names", () => {
    expect(normalizeIdleTimeoutMinutes(0)).toBe(0);
    expect(normalizeIdleTimeoutMinutes("1")).toBe(1);
    expect(normalizeIdleTimeoutMinutes(5)).toBe(5);
    expect(normalizeIdleTimeoutMinutes(15)).toBe(15);
    expect(normalizeIdleTimeoutMinutes(99)).toBe(5);

    expect(
      parseDeviceNameFromUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
      )
    ).toBe("iPhone · Safari");
  });

  it("hashes and verifies app lock passwords/PINs safely with scrypt", () => {
    const hashA = hashAppLockPassword("123456");
    const hashB = hashAppLockPassword("123456");

    expect(hashA).not.toBe(hashB);
    expect(verifyAppLockPassword("123456", hashA)).toBe(true);
    expect(verifyAppLockPassword("wrong-pin", hashA)).toBe(false);
    expect(verifyAppLockPassword("", hashA)).toBe(false);
    expect(verifyAppLockPassword("123456", "malformed")).toBe(false);
  });

  it("enforces mandatory backup PIN when enabling biometric lock", () => {
    expect(
      validateBiometricBackupPinPolicy({
        nextBiometricEnabled: true,
        hasPasswordAfter: false,
      }).ok
    ).toBe(false);

    expect(
      validateBiometricBackupPinPolicy({
        nextBiometricEnabled: true,
        hasPasswordAfter: true,
        removePassword: true,
      }).ok
    ).toBe(false);

    expect(
      validateBiometricBackupPinPolicy({
        nextBiometricEnabled: true,
        hasPasswordAfter: true,
        requestedPasswordEnabled: false,
      }).ok
    ).toBe(false);

    expect(
      validateBiometricBackupPinPolicy({
        nextBiometricEnabled: true,
        hasPasswordAfter: true,
      })
    ).toEqual({ ok: true, enforcedPasswordEnabled: true });

    expect(
      validateBiometricBackupPinPolicy({
        nextBiometricEnabled: false,
        hasPasswordAfter: false,
        removePassword: true,
      })
    ).toEqual({ ok: true, enforcedPasswordEnabled: undefined });
  });

  it("validates recent Google OAuth timestamps for stranded account recovery", () => {
    const now = 1_700_000_000_000;
    expect(isRecentOAuthTimestamp(undefined, now)).toBe(false);
    expect(isRecentOAuthTimestamp(null, now)).toBe(false);
    expect(isRecentOAuthTimestamp(now - 60_000, now)).toBe(true);
    expect(
      isRecentOAuthTimestamp(now - RECENT_OAUTH_RECOVERY_WINDOW_MS - 1, now)
    ).toBe(false);
  });

  it("rate limits repeated failed app password guesses and resets on success", () => {
    const email = "ratelimit@example.com";
    const now = 1_700_000_000_000;
    clearPasswordVerifyFailures(email);

    expect(checkPasswordVerifyRateLimit(email, now)).toEqual({ allowed: true });

    for (let i = 1; i < PASSWORD_VERIFY_MAX_FAILURES; i++) {
      const res = recordPasswordVerifyFailure(email, now + i * 1000);
      expect(res.locked).toBe(false);
    }

    const lockedRes = recordPasswordVerifyFailure(
      email,
      now + PASSWORD_VERIFY_MAX_FAILURES * 1000
    );
    expect(lockedRes.locked).toBe(true);
    expect(lockedRes.retryAfterSeconds).toBeGreaterThan(0);

    const blockedCheck = checkPasswordVerifyRateLimit(
      email,
      now + PASSWORD_VERIFY_MAX_FAILURES * 1000 + 5000
    );
    expect(blockedCheck.allowed).toBe(false);

    // Expires after lockout window
    expect(
      checkPasswordVerifyRateLimit(
        email,
        now +
          PASSWORD_VERIFY_MAX_FAILURES * 1000 +
          PASSWORD_VERIFY_LOCKOUT_MS +
          1
      )
    ).toEqual({ allowed: true });

    // Clears immediately on successful verify
    recordPasswordVerifyFailure(email, now);
    clearPasswordVerifyFailures(email);
    expect(checkPasswordVerifyRateLimit(email, now)).toEqual({ allowed: true });
  });
});
