import "server-only";

import { AuthError } from "@/lib/auth/errors";
import { authErrorResponse, authJson } from "@/lib/auth/http";
import { toDatabaseError } from "@/lib/database-errors";
import { EncounterConflictError, EncounterInputError } from "@/lib/encounters/validation";

export async function readEncounterJson(request: Request): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json") throw new EncounterInputError("Send encounter information as JSON.");
  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 24_576) throw new EncounterInputError("The encounter request is too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new EncounterInputError();
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 24_576) { await reader.cancel(); throw new EncounterInputError("The encounter request is too large."); }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof EncounterInputError) throw error;
    throw new EncounterInputError();
  } finally { reader.releaseLock(); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown; }
  catch { throw new EncounterInputError("Enter valid JSON clinical information."); }
}

export function encounterErrorResponse(error: unknown): Response {
  if (error instanceof AuthError) return authErrorResponse(error);
  if (error instanceof EncounterInputError) return authJson({ error: error.message }, 400);
  if (error instanceof EncounterConflictError) return authJson({ error: error.message }, 409);
  const databaseError = toDatabaseError(error);
  if (databaseError.code === "DUPLICATE_KEY") return authJson({ error: "An encounter already exists for this appointment." }, 409);
  if (databaseError.code === "VALIDATION_FAILED") return authJson({ error: "Check the clinical information and try again." }, 400);
  if (databaseError.code === "DATABASE_UNAVAILABLE" || databaseError.code === "MISSING_CONFIGURATION") return authJson({ error: "Clinical records are temporarily unavailable." }, 503);
  console.error("Clinical encounter request failed:", databaseError.code);
  return authJson({ error: "The encounter request could not be completed." }, 500);
}
