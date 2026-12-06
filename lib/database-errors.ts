import "server-only";

import mongoose from "mongoose";
import { InvalidObjectIdError } from "@/lib/utils/object-id";

export type DatabaseErrorCode =
  | "MISSING_CONFIGURATION"
  | "INVALID_CONNECTION_STRING"
  | "UNSAFE_DATABASE_TARGET"
  | "UNSAFE_BOOTSTRAP_TARGET"
  | "AUTHENTICATION_FAILED"
  | "DATABASE_UNAVAILABLE"
  | "DUPLICATE_KEY"
  | "INVALID_OBJECT_ID"
  | "VALIDATION_FAILED"
  | "DATABASE_OPERATION_FAILED";

const safeMessages: Record<DatabaseErrorCode, string> = {
  MISSING_CONFIGURATION: "MONGODB_URI is not configured on the server.",
  INVALID_CONNECTION_STRING: "MONGODB_URI must be a valid mongodb:// or mongodb+srv:// connection string.",
  UNSAFE_DATABASE_TARGET: "Database verification and index creation require a database name ending in dev, development, test, or testing.",
  UNSAFE_BOOTSTRAP_TARGET: "Initial administrator bootstrap is restricted to a development database.",
  AUTHENTICATION_FAILED: "MongoDB authentication failed. Check the database user's credentials and permissions.",
  DATABASE_UNAVAILABLE: "MongoDB is unavailable. Check the cluster status and network access configuration.",
  DUPLICATE_KEY: "A record with one of these unique values already exists.",
  INVALID_OBJECT_ID: "The requested record identifier is invalid.",
  VALIDATION_FAILED: "The database record did not pass validation.",
  DATABASE_OPERATION_FAILED: "The database operation could not be completed.",
};

export class DatabaseError extends Error {
  readonly code: DatabaseErrorCode;
  // Retained for server-side diagnostics only; callers must not serialize or log it directly.
  readonly originalError: unknown;

  constructor(code: DatabaseErrorCode, originalError?: unknown) {
    super(safeMessages[code]);
    this.name = "DatabaseError";
    this.code = code;
    this.originalError = originalError;
  }
}

export function toDatabaseError(error: unknown): DatabaseError {
  if (error instanceof DatabaseError) {
    return error;
  }

  if (error instanceof mongoose.Error.ValidationError) {
    return new DatabaseError("VALIDATION_FAILED", error);
  }

  if (error instanceof mongoose.Error.CastError && error.kind === "ObjectId") {
    return new DatabaseError("INVALID_OBJECT_ID", error);
  }

  if (error instanceof InvalidObjectIdError) {
    return new DatabaseError("INVALID_OBJECT_ID", error);
  }

  if (typeof error === "object" && error !== null) {
    const candidate = error as { code?: unknown; name?: unknown };

    if (candidate.code === 11000) {
      return new DatabaseError("DUPLICATE_KEY", error);
    }

    if (candidate.code === 18 || (candidate.name === "MongoServerError" && candidate.code === 8000)) {
      return new DatabaseError("AUTHENTICATION_FAILED", error);
    }

    if (typeof candidate.name === "string" && /Mongo(ServerSelection|Network|Timeout)/i.test(candidate.name)) {
      return new DatabaseError("DATABASE_UNAVAILABLE", error);
    }
  }

  return new DatabaseError("DATABASE_OPERATION_FAILED", error);
}
