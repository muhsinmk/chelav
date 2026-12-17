import { NextResponse } from "next/server";
import {
  verifyRegistrationResponse,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import {
  getWebAuthnStateForUser,
  saveWebAuthnCredential,
  upsertUserSecuritySettings,
} from "@/lib/data";
import { generateId } from "@/lib/utils";
import {
  consumeChallengeToken,
  hashAppLockPassword,
  parseDeviceNameFromUserAgent,
  validateBiometricBackupPinPolicy,
} from "@/lib/webauthn-crypto";
import {
  attachUnlockCookie,
  clearChallengeCookie,
  getApiAuthContext,
  getRpConfigForRequest,
  isSecureRequest,
  readChallengeCookie,
  requireAppUnlockedIfEnabled,
  unauthorizedJson,
} from "@/lib/webauthn-server";

export async function POST(request: Request) {
  const auth = await getApiAuthContext();
  if (!auth) return unauthorizedJson();

  const secure = isSecureRequest(request);
  const rawChallengeCookie = await readChallengeCookie();
  const challengePayload = consumeChallengeToken(
    rawChallengeCookie,
    "register",
    auth.email
  );

  if (!challengePayload) {
    const res = NextResponse.json(
      { error: "Registration challenge missing or expired. Please try again." },
      { status: 400 }
    );
    clearChallengeCookie(res, secure);
    return res;
  }

  let body: {
    response?: RegistrationResponseJSON;
    deviceName?: string;
    enableLock?: boolean;
    appPassword?: string;
  };
  try {
    body = (await request.json()) as typeof body;
    if (!body?.response || typeof body.response !== "object") {
      throw new Error("Missing registration response");
    }
  } catch {
    const res = NextResponse.json(
      { error: "Invalid registration payload" },
      { status: 400 }
    );
    clearChallengeCookie(res, secure);
    return res;
  }

  try {
    const preState = await getWebAuthnStateForUser(auth.email);
    const lockRejection = await requireAppUnlockedIfEnabled(
      auth.email,
      preState
    );
    if (lockRejection) {
      clearChallengeCookie(lockRejection, secure);
      return lockRejection;
    }

    const desiredEnable =
      body.enableLock !== undefined
        ? Boolean(body.enableLock)
        : !preState.settings.biometric_enabled
          ? true
          : preState.settings.biometric_enabled;
    const suppliedPassword =
      typeof body.appPassword === "string" ? body.appPassword : undefined;

    if (
      suppliedPassword !== undefined &&
      (suppliedPassword.length < 4 || suppliedPassword.length > 64)
    ) {
      const res = NextResponse.json(
        {
          error:
            "Backup App PIN / Password must be between 4 and 64 characters.",
        },
        { status: 400 }
      );
      clearChallengeCookie(res, secure);
      return res;
    }

    const pinPolicy = validateBiometricBackupPinPolicy({
      nextBiometricEnabled: desiredEnable,
      hasPasswordAfter:
        preState.settings.has_password || suppliedPassword !== undefined,
    });
    if (!pinPolicy.ok) {
      const res = NextResponse.json(
        { error: pinPolicy.error },
        { status: 400 }
      );
      clearChallengeCookie(res, secure);
      return res;
    }

    const rpConfig = getRpConfigForRequest(request);
    const verification = await verifyRegistrationResponse({
      response: body.response,
      expectedChallenge: challengePayload.challenge,
      expectedOrigin: rpConfig.expectedOrigins,
      expectedRPID: rpConfig.rpID,
      requireUserVerification: true,
    });

    if (!verification.verified || !verification.registrationInfo) {
      const res = NextResponse.json(
        { error: "Biometric registration could not be verified" },
        { status: 400 }
      );
      clearChallengeCookie(res, secure);
      return res;
    }

    const { credential } = verification.registrationInfo;
    const rawDeviceName =
      typeof body.deviceName === "string" && body.deviceName.trim()
        ? body.deviceName.trim().slice(0, 60)
        : parseDeviceNameFromUserAgent(request.headers.get("user-agent"));

    const transports =
      credential.transports && credential.transports.length > 0
        ? credential.transports
        : (body.response.response?.transports ?? []);

    const id = generateId("cred");
    const createdAt = new Date().toISOString();

    await saveWebAuthnCredential({
      id,
      userEmail: auth.email,
      credentialId: credential.id,
      publicKey: credential.publicKey,
      counter: credential.counter,
      transports,
      deviceName: rawDeviceName,
      createdAt,
    });

    const shouldEnable =
      body.enableLock !== undefined
        ? Boolean(body.enableLock)
        : !preState.settings.biometric_enabled
          ? true
          : preState.settings.biometric_enabled;

    const wasAnyEnabled =
      preState.settings.biometric_enabled ||
      (preState.settings.password_enabled && preState.settings.has_password);

    const passwordHash = suppliedPassword
      ? hashAppLockPassword(suppliedPassword)
      : undefined;

    const settings = await upsertUserSecuritySettings({
      userEmail: auth.email,
      biometricEnabled: shouldEnable,
      passwordHash,
      passwordEnabled: shouldEnable
        ? true
        : suppliedPassword
          ? true
          : undefined,
      idleTimeoutMinutes:
        !wasAnyEnabled && shouldEnable
          ? 0
          : preState.settings.idle_timeout_minutes,
    });

    const biometricEnabled = settings.biometric_enabled;
    const passwordEnabled = settings.password_enabled && settings.has_password;
    const anyEnabled = biometricEnabled || passwordEnabled;

    const res = NextResponse.json({
      ok: true,
      credential: {
        id,
        deviceName: rawDeviceName,
        transports,
        createdAt,
      },
      enabled: anyEnabled,
      biometricEnabled,
      passwordEnabled,
      hasPassword: settings.has_password,
      idleTimeoutMinutes: settings.idle_timeout_minutes,
    });

    clearChallengeCookie(res, secure);
    if (anyEnabled) {
      attachUnlockCookie(
        res,
        auth.email,
        settings.idle_timeout_minutes,
        secure
      );
    }
    return res;
  } catch (err) {
    console.error("[WebAuthn:register:verify]", err);
    const res = NextResponse.json(
      { error: "Biometric registration verification failed" },
      { status: 400 }
    );
    clearChallengeCookie(res, secure);
    return res;
  }
}
