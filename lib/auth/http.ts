import "server-only";

import { AuthError } from "@/lib/auth/errors";
import { DatabaseError } from "@/lib/database-errors";

const noStoreHeaders = {
  "Cache-Control": "no-store, max-age=0",
  Pragma: "no-cache",
};

export function authJson(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: noStoreHeaders });
}

export function authErrorResponse(error: unknown): Response {
  if (error instanceof AuthError) {
    const statuses = {
      UNAUTHENTICATED: 401,
      FORBIDDEN: 403,
      INVALID_ORIGIN: 403,
      INVALID_INPUT: 400,
      RATE_LIMITED: 429,
      CONFIGURATION: 503,
      BOOTSTRAP_ALREADY_USED: 409,
      EMAIL_ALREADY_EXISTS: 409,
    } as const;

    return authJson({ error: error.message }, statuses[error.code]);
  }

  if (error instanceof DatabaseError && error.code === "DATABASE_UNAVAILABLE") {
    return authJson({ error: "Authentication service is temporarily unavailable." }, 503);
  }

  const code = error instanceof DatabaseError ? error.code : "UNEXPECTED_AUTH_ERROR";
  console.error("Authentication request failed:", code);
  return authJson({ error: "The request could not be completed." }, 500);
}
