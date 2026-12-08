import { NextResponse } from "next/server";
import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { getWebAuthnStateForUser } from "@/lib/data";
import { sealChallengeToken } from "@/lib/webauthn-crypto";
import {
  attachChallengeCookie,
  getApiAuthContext,
  getRpConfigForRequest,
  isSecureRequest,
  unauthorizedJson,
} from "@/lib/webauthn-server";

export async function POST(request: Request) {
  const auth = await getApiAuthContext();
  if (!auth) return unauthorizedJson();

  try {
    const rpConfig = getRpConfigForRequest(request);
    const state = await getWebAuthnStateForUser(auth.email);

    if (state.credentials.length === 0) {
      return NextResponse.json(
        {
          error: "No registered biometric credentials found for this account.",
        },
        { status: 400 }
      );
    }

    const options = await generateAuthenticationOptions({
      rpID: rpConfig.rpID,
      userVerification: "required",
      allowCredentials: state.credentials.map((cred) => ({
        id: cred.credential_id,
        ...(cred.transports.length > 0 ? { transports: cred.transports } : {}),
      })),
    });

    const challengeToken = sealChallengeToken({
      userEmail: auth.email,
      challenge: options.challenge,
      type: "auth",
    });

    const response = NextResponse.json(options);
    attachChallengeCookie(response, challengeToken, isSecureRequest(request));
    return response;
  } catch (err) {
    console.error("[WebAuthn:auth:options]", err);
    return NextResponse.json(
      { error: "Failed to generate authentication options" },
      { status: 500 }
    );
  }
}
