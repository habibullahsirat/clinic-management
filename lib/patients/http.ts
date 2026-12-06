import "server-only";

import { AuthError } from "@/lib/auth/errors";
import { authErrorResponse, authJson } from "@/lib/auth/http";
import { toDatabaseError } from "@/lib/database-errors";
import { PatientInputError } from "@/lib/patients/validation";

export async function readPatientJson(request: Request): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json") throw new PatientInputError();
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > 16_384) throw new PatientInputError();
  const reader = request.body?.getReader();
  if (!reader) throw new PatientInputError();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 16_384) { await reader.cancel(); throw new PatientInputError(); }
      chunks.push(value);
    }
  } catch {
    throw new PatientInputError();
  } finally {
    reader.releaseLock();
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown; }
  catch { throw new PatientInputError(); }
}

export function patientErrorResponse(error: unknown): Response {
  if (error instanceof AuthError) return authErrorResponse(error);
  if (error instanceof PatientInputError) return authJson({ error: error.message }, 400);
  const databaseError = toDatabaseError(error);
  if (databaseError.code === "DUPLICATE_KEY") return authJson({ error: "The patient could not be registered. Please retry." }, 409);
  if (databaseError.code === "VALIDATION_FAILED") return authJson({ error: "Check the patient information and try again." }, 400);
  if (databaseError.code === "DATABASE_UNAVAILABLE" || databaseError.code === "MISSING_CONFIGURATION") return authJson({ error: "Patient management is temporarily unavailable." }, 503);
  console.error("Patient management request failed:", databaseError.code);
  return authJson({ error: "The patient request could not be completed." }, 500);
}
