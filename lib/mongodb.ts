import "server-only";

import mongoose from "mongoose";
import { toDatabaseError } from "@/lib/database-errors";
import { getMongoUri } from "@/lib/env";

interface MongooseCache {
  connection: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

type GlobalWithMongooseCache = typeof globalThis & {
  mongooseCache?: MongooseCache;
};

const globalWithCache = globalThis as GlobalWithMongooseCache;
const cache = (globalWithCache.mongooseCache ??= {
  connection: null,
  promise: null,
});

export async function connectToDatabase(): Promise<typeof mongoose> {
  if (cache.connection && mongoose.connection.readyState === 1) {
    return cache.connection;
  }

  if (!cache.promise) {
    const uri = getMongoUri();
    const pendingConnection = mongoose.connect(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 30_000,
      connectTimeoutMS: 30_000,
      autoIndex: false,
    });

    cache.promise = pendingConnection
      .then((connection) => {
        cache.connection = connection;
        return connection;
      })
      .catch((error: unknown) => {
        cache.connection = null;
        throw toDatabaseError(error);
      })
      .finally(() => {
        cache.promise = null;
      });
  }

  return cache.promise;
}
