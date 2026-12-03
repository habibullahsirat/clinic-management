import { loadEnvConfig } from "@next/env";
import mongoose from "mongoose";

loadEnvConfig(process.cwd());

function getDatabaseName(uri: string): string {
  const parsed = new URL(uri);
  if (parsed.protocol !== "mongodb:" && parsed.protocol !== "mongodb+srv:") {
    throw new Error("The configured test database URI is invalid.");
  }
  return decodeURIComponent(parsed.pathname.slice(1).split("/")[0] ?? "");
}

async function verifyAuthTestDatabase(): Promise<void> {
  const uri = process.env.MONGODB_TEST_URI;
  if (!uri) throw new Error("MONGODB_TEST_URI is required; no database fallback is permitted.");
  if (process.env.NODE_ENV === "production") throw new Error("Test database verification is disabled in production.");
  if (getDatabaseName(uri) !== "mediflow_test") {
    throw new Error("Authentication integration tests require the exact database name mediflow_test.");
  }

  try {
    await mongoose.connect(uri, { autoIndex: false, serverSelectionTimeoutMS: 15_000 });
    const database = mongoose.connection.db;
    if (!database || database.databaseName !== "mediflow_test") {
      throw new Error("MongoDB connected to an unexpected database.");
    }
    await database.admin().ping();
    console.log(`Authentication test database connectivity: verified (${database.databaseName})`);
    console.log(`Connection state: ${mongoose.connection.readyState} (connected)`);
  } finally {
    await mongoose.disconnect();
  }
}

verifyAuthTestDatabase().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Authentication test database verification failed.");
  process.exitCode = 1;
});
