import "server-only";

import { DatabaseError } from "@/lib/database-errors";

export function getMongoUri(): string {
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri) {
    throw new DatabaseError("MISSING_CONFIGURATION");
  }

  try {
    const parsedUri = new URL(uri);
    const supportedProtocol = parsedUri.protocol === "mongodb:" || parsedUri.protocol === "mongodb+srv:";

    if (!supportedProtocol || !parsedUri.hostname) {
      throw new Error("Invalid MongoDB connection string");
    }
  } catch {
    throw new DatabaseError("INVALID_CONNECTION_STRING");
  }

  return uri;
}
