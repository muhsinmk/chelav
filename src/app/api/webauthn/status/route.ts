import { NextResponse } from "next/server";
import { getWebAuthnStateForUser } from "@/lib/data";
import { isRecentOAuthTimestamp } from "@/lib/webauthn-crypto";
import {
  getApiAuthContext,
  readUnlockStatus,
  unauthorizedJson,
} from "@/lib/webauthn-server";

export async function GET() {
  const auth = await getApiAuthContext();
  if (!auth) return unauthorizedJson();

  try {
    const [state, unlock] = await Promise.all([
      getWebAuthnStateForUser(auth.email),
      readUnlockStatus(auth.email),
    ]);

    const biometricEnabled =
      state.settings.biometric_enabled && state.credentials.length > 0;
    const passwordEnabled =
      state.settings.password_enabled && state.settings.has_password;

    return NextResponse.json({
      enabled: biometricEnabled || passwordEnabled,
      biometricEnabled,
      passwordEnabled,
      hasPassword: state.settings.has_password,
      needsBackupPinSetup: biometricEnabled && !passwordEnabled,
      recentOAuth: isRecentOAuthTimestamp(auth.oauthAt),
      idleTimeoutMinutes: state.settings.idle_timeout_minutes,
      unlocked: unlock.unlocked,
      unlockExpiresAt: unlock.unlockExpiresAt,
      credentials: state.credentials.map((c) => ({
        id: c.id,
        deviceName: c.device_name,
        transports: c.transports,
        createdAt: c.created_at,
      })),
    });
  } catch (err) {
    console.error("[WebAuthn:status]", err);
    return NextResponse.json(
      { error: "Failed to load biometric security status" },
      { status: 500 }
    );
  }
}
