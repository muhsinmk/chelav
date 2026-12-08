import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getWebAuthnStateForUser,
  upsertUserSecuritySettings,
} from "@/lib/data";
import { normalizeIdleTimeoutMinutes } from "@/lib/webauthn-crypto";
import {
  attachUnlockCookie,
  clearUnlockCookie,
  getApiAuthContext,
  isSecureRequest,
  unauthorizedJson,
} from "@/lib/webauthn-server";

const updateSettingsSchema = z.object({
  enabled: z.boolean().optional(),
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
      { error: "Invalid security settings payload" },
      { status: 400 }
    );
  }

  try {
    const current = await getWebAuthnStateForUser(auth.email);
    const nextEnabled =
      parsedBody.enabled !== undefined
        ? parsedBody.enabled
        : current.settings.biometric_enabled;
    const nextTimeout =
      parsedBody.idleTimeoutMinutes !== undefined
        ? normalizeIdleTimeoutMinutes(parsedBody.idleTimeoutMinutes)
        : current.settings.idle_timeout_minutes;

    if (nextEnabled && current.credentials.length === 0) {
      return NextResponse.json(
        {
          error:
            "Register at least one biometric device before enabling app lock.",
        },
        { status: 400 }
      );
    }

    const updated = await upsertUserSecuritySettings({
      userEmail: auth.email,
      biometricEnabled: nextEnabled,
      idleTimeoutMinutes: nextTimeout,
    });

    const secure = isSecureRequest(request);
    const response = NextResponse.json({
      ok: true,
      enabled: updated.biometric_enabled,
      idleTimeoutMinutes: updated.idle_timeout_minutes,
    });

    if (updated.biometric_enabled) {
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
