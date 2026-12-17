import { NextResponse } from "next/server";
import { generateRegistrationOptions } from "@simplewebauthn/server";
import { getWebAuthnStateForUser } from "@/lib/data";
import { sealChallengeToken } from "@/lib/webauthn-crypto";
import {
  attachChallengeCookie,
  getApiAuthContext,
  getRpConfigForRequest,
  isSecureRequest,
  requireAppUnlockedIfEnabled,
  unauthorizedJson,
} from "@/lib/webauthn-server";

export async function POST(request: Request) {
  const auth = await getApiAuthContext();
  if (!auth) return unauthorizedJson();

  try {
    let allowCrossPlatform = false;
    try {
      const body = (await request.json()) as { allowCrossPlatform?: boolean };
      allowCrossPlatform = Boolean(body?.allowCrossPlatform);
    } catch {
      // Empty body defaults to platform authenticator preference
    }

    const rpConfig = getRpConfigForRequest(request);
    const state = await getWebAuthnStateForUser(auth.email);
    const lockRejection = await requireAppUnlockedIfEnabled(auth.email, state);
    if (lockRejection) return lockRejection;

    const options = await generateRegistrationOptions({
      rpName: rpConfig.rpName,
      rpID: rpConfig.rpID,
      userName: auth.email,
      userDisplayName: auth.name,
      attestationType: "none",
      excludeCredentials: state.credentials.map((cred) => ({
        id: cred.credential_id,
        ...(cred.transports.length > 0 ? { transports: cred.transports } : {}),
      })),
      authenticatorSelection: {
        ...(allowCrossPlatform ? {} : { authenticatorAttachment: "platform" }),
        userVerification: "required",
        residentKey: "preferred",
      },
    });

    const challengeToken = sealChallengeToken({
      userEmail: auth.email,
      challenge: options.challenge,
      type: "register",
    });

    const response = NextResponse.json(options);
    attachChallengeCookie(response, challengeToken, isSecureRequest(request));
    return response;
  } catch (err) {
    console.error("[WebAuthn:register:options]", err);
    return NextResponse.json(
      { error: "Failed to generate registration options" },
      { status: 500 }
    );
  }
}
