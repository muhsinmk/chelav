import { NextResponse } from "next/server";
import {
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
} from "@simplewebauthn/server";
import {
  getWebAuthnStateForUser,
  updateWebAuthnCredentialCounter,
} from "@/lib/data";
import { consumeChallengeToken } from "@/lib/webauthn-crypto";
import {
  attachUnlockCookie,
  clearChallengeCookie,
  getApiAuthContext,
  getRpConfigForRequest,
  getUnlockTtlMs,
  isSecureRequest,
  readChallengeCookie,
  unauthorizedJson,
} from "@/lib/webauthn-server";

export async function POST(request: Request) {
  const auth = await getApiAuthContext();
  if (!auth) return unauthorizedJson();

  const secure = isSecureRequest(request);
  const rawChallengeCookie = await readChallengeCookie();
  const challengePayload = consumeChallengeToken(
    rawChallengeCookie,
    "auth",
    auth.email
  );

  if (!challengePayload) {
    const res = NextResponse.json(
      {
        error: "Biometric challenge missing or expired. Please try again.",
      },
      { status: 400 }
    );
    clearChallengeCookie(res, secure);
    return res;
  }

  let body: { response?: AuthenticationResponseJSON };
  try {
    body = (await request.json()) as typeof body;
    if (!body?.response || typeof body.response !== "object") {
      throw new Error("Missing authentication response");
    }
  } catch {
    const res = NextResponse.json(
      { error: "Invalid authentication payload" },
      { status: 400 }
    );
    clearChallengeCookie(res, secure);
    return res;
  }

  try {
    const state = await getWebAuthnStateForUser(auth.email);
    const matchingCred = state.credentials.find(
      (c) => c.credential_id === body.response!.id
    );

    if (!matchingCred) {
      const res = NextResponse.json(
        { error: "Passkey not recognized for this account." },
        { status: 403 }
      );
      clearChallengeCookie(res, secure);
      return res;
    }

    const rpConfig = getRpConfigForRequest(request);
    const verification = await verifyAuthenticationResponse({
      response: body.response,
      expectedChallenge: challengePayload.challenge,
      expectedOrigin: rpConfig.expectedOrigins,
      expectedRPID: rpConfig.rpID,
      credential: {
        id: matchingCred.credential_id,
        publicKey: matchingCred.public_key,
        counter: matchingCred.counter,
        transports: matchingCred.transports,
      },
      requireUserVerification: true,
    });

    if (!verification.verified) {
      const res = NextResponse.json(
        { error: "Biometric verification failed." },
        { status: 401 }
      );
      clearChallengeCookie(res, secure);
      return res;
    }

    await updateWebAuthnCredentialCounter(
      matchingCred,
      verification.authenticationInfo.newCounter
    );

    const unlockExpiresAt =
      Date.now() + getUnlockTtlMs(state.settings.idle_timeout_minutes);
    const res = NextResponse.json({ ok: true, unlockExpiresAt });
    clearChallengeCookie(res, secure);
    attachUnlockCookie(
      res,
      auth.email,
      state.settings.idle_timeout_minutes,
      secure
    );
    return res;
  } catch (err) {
    console.error("[WebAuthn:auth:verify]", err);
    const res = NextResponse.json(
      { error: "Biometric authentication failed." },
      { status: 400 }
    );
    clearChallengeCookie(res, secure);
    return res;
  }
}
