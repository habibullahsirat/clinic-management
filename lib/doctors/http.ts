import "server-only";

import { AuthError } from "@/lib/auth/errors";
import { authErrorResponse, authJson } from "@/lib/auth/http";
import { toDatabaseError } from "@/lib/database-errors";
import { DoctorConflictError, DoctorInputError } from "@/lib/doctors/validation";

export async function readDoctorJson(request: Request): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json") throw new DoctorInputError();
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > 16_384) throw new DoctorInputError();
  const reader = request.body?.getReader();
  if (!reader) throw new DoctorInputError();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 16_384) { await reader.cancel(); throw new DoctorInputError(); }
      chunks.push(value);
    }
  } catch { throw new DoctorInputError(); }
  finally { reader.releaseLock(); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown; }
  catch { throw new DoctorInputError(); }
}

export function doctorErrorResponse(error: unknown): Response {
  if (error instanceof AuthError) return authErrorResponse(error);
  if (error instanceof DoctorConflictError) return authJson({ error: error.message }, 409);
  if (error instanceof DoctorInputError) return authJson({ error: error.message }, 400);
  const databaseError = toDatabaseError(error);
  if (databaseError.code === "DUPLICATE_KEY") return authJson({ error: "The doctor record conflicts with an existing clinic record." }, 409);
  if (databaseError.code === "VALIDATION_FAILED") return authJson({ error: "Check the doctor information and try again." }, 400);
  if (databaseError.code === "DATABASE_UNAVAILABLE" || databaseError.code === "MISSING_CONFIGURATION") return authJson({ error: "Doctor management is temporarily unavailable." }, 503);
  console.error("Doctor management request failed:", databaseError.code);
  return authJson({ error: "The doctor request could not be completed." }, 500);
}
