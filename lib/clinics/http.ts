import "server-only";

import { AuthError } from "@/lib/auth/errors";
import { authErrorResponse, authJson } from "@/lib/auth/http";
import { ClinicInputError } from "@/lib/clinics/validation";
import { InvitationOperationError } from "@/lib/clinics/invitations";
import { toDatabaseError } from "@/lib/database-errors";

export async function readClinicJson(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  if (contentType !== "application/json") throw new ClinicInputError();
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > 16_384) throw new ClinicInputError();
  const reader = request.body?.getReader();
  if (!reader) throw new ClinicInputError();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 16_384) {
        await reader.cancel();
        throw new ClinicInputError();
      }
      chunks.push(value);
    }
  } catch {
    throw new ClinicInputError();
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    throw new ClinicInputError();
  }
}

export function clinicErrorResponse(error: unknown): Response {
  if (error instanceof AuthError) return authErrorResponse(error);
  if (error instanceof ClinicInputError) return authJson({ error: error.message }, 400);
  if (error instanceof InvitationOperationError) {
    const responses = {
      NOT_FOUND: { status: 404, message: "The clinic invitation was not found or is no longer valid." },
      INACTIVE_CLINIC: { status: 409, message: "This clinic is inactive and cannot accept owner invitations." },
      EXISTING_OWNER: { status: 409, message: "This clinic already has an owner membership." },
      EXISTING_MEMBERSHIP: { status: 409, message: "This account already has a membership in this clinic." },
      EXISTING_ACCOUNT: { status: 409, message: "Sign in with the invited email address to accept this invitation." },
      ALREADY_USED: { status: 409, message: "This invitation is no longer available. Ask the clinic administrator for a new invitation." },
    } as const;
    const response = responses[error.code];
    return authJson({ error: response.message }, response.status);
  }

  const databaseError = toDatabaseError(error);
  if (databaseError.code === "DUPLICATE_KEY") {
    return authJson({ error: "A clinic or invitation with those details already exists." }, 409);
  }
  if (databaseError.code === "VALIDATION_FAILED") {
    return authJson({ error: "Check the clinic details and try again." }, 400);
  }
  if (databaseError.code === "DATABASE_UNAVAILABLE" || databaseError.code === "MISSING_CONFIGURATION") {
    return authJson({ error: "Clinic management is temporarily unavailable." }, 503);
  }
  console.error("Clinic management request failed:", databaseError.code);
  return authJson({ error: "The clinic request could not be completed." }, 500);
}
