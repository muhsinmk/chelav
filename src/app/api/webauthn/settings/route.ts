import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getWebAuthnStateForUser,
  upsertUserSecuritySettings,
} from "@/lib/data";
import {
  hashAppLockPassword,
  normalizeIdleTimeoutMinutes,
  validateBiometricBackupPinPolicy,
} from "@/lib/webauthn-crypto";
import {
  attachUnlockCookie,
  clearUnlockCookie,
  getApiAuthContext,
  isSecureRequest,
  requireAppUnlockedIfEnabled,
  unauthorizedJson,
} from "@/lib/webauthn-server";

const updateSettingsSchema = z.object({
  enabled: z.boolean().optional(),
  passwordEnabled: z.boolean().optional(),
  appPassword: z.string().min(4).max(64).optional(),
  removePassword: z.boolean().optional(),
  idleTimeoutMinutes: z
    .union([z.literal(0), z.literal(1), z.literal(5), z.literal(15)])
    .optional(),
});

export async function PATCH(request: Request) {
  const auth = await getApiAuthContext();
  if (!auth) return unauthorizedJson();

  let parsedBody: z.infer<typeof updateSettingsSchema>;
  try {
    const json = await request.json();
    parsedBody = updateSettingsSchema.parse(json);
  } catch {
    return NextResponse.json(
      {
        error:
          "Invalid security settings payload. Password / PIN must be 4–64 characters.",
      },
      { status: 400 }
    );
  }

  try {
    const current = await getWebAuthnStateForUser(auth.email);
    const lockRejection = await requireAppUnlockedIfEnabled(
      auth.email,
      current
    );
    if (lockRejection) return lockRejection;

    const wasAnyEnabled =
      (current.settings.biometric_enabled && current.credentials.length > 0) ||
      (current.settings.password_enabled && current.settings.has_password);
    const nextBiometricEnabled =
      parsedBody.enabled !== undefined
        ? parsedBody.enabled
        : current.settings.biometric_enabled;

    if (nextBiometricEnabled && current.credentials.length === 0) {
      return NextResponse.json(
        {
          error:
            "Register at least one biometric device before enabling fingerprint/Face ID lock.",
        },
        { status: 400 }
      );
    }

    let nextPasswordHash: string | undefined;
    let nextPasswordEnabled = parsedBody.passwordEnabled;

    if (parsedBody.removePassword) {
      nextPasswordHash = "";
      nextPasswordEnabled = false;
    } else if (parsedBody.appPassword !== undefined) {
      nextPasswordHash = hashAppLockPassword(parsedBody.appPassword);
      if (nextPasswordEnabled === undefined) {
        nextPasswordEnabled = true;
      }
    } else if (nextPasswordEnabled === true && !current.settings.has_password) {
      return NextResponse.json(
        { error: "Set an app password or PIN before enabling password lock." },
        { status: 400 }
      );
    }

    const hasPasswordAfter = parsedBody.removePassword
      ? false
      : current.settings.has_password || parsedBody.appPassword !== undefined;
    const pinPolicy = validateBiometricBackupPinPolicy({
      nextBiometricEnabled,
      hasPasswordAfter,
      requestedPasswordEnabled: nextPasswordEnabled,
      removePassword: parsedBody.removePassword,
    });
    if (!pinPolicy.ok) {
      return NextResponse.json({ error: pinPolicy.error }, { status: 400 });
    }
    nextPasswordEnabled = pinPolicy.enforcedPasswordEnabled;

    const willBeAnyEnabled =
      nextBiometricEnabled ||
      (nextPasswordEnabled !== undefined
        ? nextPasswordEnabled
        : current.settings.password_enabled && current.settings.has_password);

    const nextTimeout =
      parsedBody.idleTimeoutMinutes !== undefined
        ? normalizeIdleTimeoutMinutes(parsedBody.idleTimeoutMinutes)
        : !wasAnyEnabled && willBeAnyEnabled
          ? 0
          : current.settings.idle_timeout_minutes;

    const updated = await upsertUserSecuritySettings({
      userEmail: auth.email,
      biometricEnabled: nextBiometricEnabled,
      passwordEnabled: nextPasswordEnabled,
      passwordHash: nextPasswordHash,
      idleTimeoutMinutes: nextTimeout,
    });

    const anyEnabled =
      (updated.biometric_enabled && current.credentials.length > 0) ||
      (updated.password_enabled && updated.has_password);

    const secure = isSecureRequest(request);
    const response = NextResponse.json({
      ok: true,
      enabled: anyEnabled,
      biometricEnabled:
        updated.biometric_enabled && current.credentials.length > 0,
      passwordEnabled: updated.password_enabled && updated.has_password,
      hasPassword: updated.has_password,
      idleTimeoutMinutes: updated.idle_timeout_minutes,
    });

    if (anyEnabled) {
      attachUnlockCookie(
        response,
        auth.email,
        updated.idle_timeout_minutes,
        secure
      );
    } else {
      clearUnlockCookie(response, secure);
    }

    return response;
  } catch (err) {
    console.error("[WebAuthn:settings]", err);
    return NextResponse.json(
      { error: "Failed to update security settings" },
      { status: 500 }
    );
  }
}
