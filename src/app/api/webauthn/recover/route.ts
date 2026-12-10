import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getWebAuthnStateForUser,
  upsertUserSecuritySettings,
} from "@/lib/data";
import {
  hashAppLockPassword,
  isRecentOAuthTimestamp,
} from "@/lib/webauthn-crypto";
import {
  attachUnlockCookie,
  getApiAuthContext,
  getUnlockTtlMs,
  isSecureRequest,
  unauthorizedJson,
} from "@/lib/webauthn-server";

const recoverSchema = z.object({
  appPassword: z.string().min(4).max(64),
});

/**
 * Recovery endpoint for accounts that enabled biometrics without setting a backup PIN.
 * Allowed strictly when:
 * 1) The account has NO existing App PIN/Password (`!has_password`), AND
 * 2) The user freshly authenticated via Google OAuth within the last 5 minutes.
 */
export async function POST(request: Request) {
  const auth = await getApiAuthContext();
  if (!auth) return unauthorizedJson();

  let appPassword: string;
  try {
    const body = await request.json();
    appPassword = recoverSchema.parse(body).appPassword;
  } catch {
    return NextResponse.json(
      { error: "Backup PIN / Password must be 4–64 characters." },
      { status: 400 }
    );
  }

  try {
    const state = await getWebAuthnStateForUser(auth.email);
    if (state.settings.has_password) {
      return NextResponse.json(
        {
          error:
            "A backup PIN / password is already configured on this account. Enter it to unlock.",
        },
        { status: 403 }
      );
    }

    if (!isRecentOAuthTimestamp(auth.oauthAt)) {
      return NextResponse.json(
        {
          error:
            "Please re-verify your Google account first before setting a backup recovery PIN.",
        },
        { status: 403 }
      );
    }

    const biometricEnabled =
      state.settings.biometric_enabled && state.credentials.length > 0;
    const passwordHash = hashAppLockPassword(appPassword);

    const updated = await upsertUserSecuritySettings({
      userEmail: auth.email,
      biometricEnabled,
      passwordEnabled: true,
      passwordHash,
      idleTimeoutMinutes: state.settings.idle_timeout_minutes,
    });

    const secure = isSecureRequest(request);
    const unlockExpiresAt =
      Date.now() + getUnlockTtlMs(updated.idle_timeout_minutes);
    const res = NextResponse.json({
      ok: true,
      enabled: biometricEnabled || updated.password_enabled,
      biometricEnabled,
      passwordEnabled: updated.password_enabled && updated.has_password,
      hasPassword: updated.has_password,
      needsBackupPinSetup: false,
      idleTimeoutMinutes: updated.idle_timeout_minutes,
      unlockExpiresAt,
    });
    attachUnlockCookie(res, auth.email, updated.idle_timeout_minutes, secure);
    return res;
  } catch (err) {
    console.error("[WebAuthn:recover]", err);
    return NextResponse.json(
      { error: "Failed to save backup PIN." },
      { status: 500 }
    );
  }
}
