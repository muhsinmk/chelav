import { NextResponse } from "next/server";
import { deleteWebAuthnCredentialForUser } from "@/lib/data";
import {
  clearUnlockCookie,
  getApiAuthContext,
  isSecureRequest,
  requireAppUnlockedIfEnabled,
  unauthorizedJson,
} from "@/lib/webauthn-server";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getApiAuthContext();
  if (!auth) return unauthorizedJson();

  const { id } = await context.params;
  if (!id || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return NextResponse.json(
      { error: "Invalid credential ID" },
      { status: 400 }
    );
  }

  try {
    const lockRejection = await requireAppUnlockedIfEnabled(auth.email);
    if (lockRejection) return lockRejection;

    const result = await deleteWebAuthnCredentialForUser(id, auth.email);
    if (!result.deleted) {
      return NextResponse.json(
        { error: "Credential not found" },
        { status: 404 }
      );
    }

    const res = NextResponse.json({
      ok: true,
      remainingCount: result.remainingCount,
    });
    if (result.remainingCount === 0) {
      clearUnlockCookie(res, isSecureRequest(request));
    }
    return res;
  } catch (err) {
    console.error("[WebAuthn:credentials:delete]", err);
    return NextResponse.json(
      { error: "Failed to remove biometric device" },
      { status: 500 }
    );
  }
}
