import "server-only";

import { createHmac } from "node:crypto";
import { getAuthSecret } from "@/lib/auth/config";
import { LoginAttemptModel, type LoginAttemptScope } from "@/lib/models/LoginAttempt";
import { connectToDatabase } from "@/lib/mongodb";
import { toDatabaseError } from "@/lib/database-errors";

const loginWindowMs = 15 * 60 * 1000;
const lockoutMs = 15 * 60 * 1000;
export const EMAIL_LOGIN_FAILURE_LIMIT = 10;
export const IP_LOGIN_FAILURE_LIMIT = 50;

export interface LoginRateLimitKeys {
  email: string;
  ip?: string;
}

function hashBucket(scope: LoginAttemptScope, value: string): string {
  return createHmac("sha256", getAuthSecret()).update(`${scope}:${value}`, "utf8").digest("hex");
}

export function createLoginRateLimitKeys(email: string, clientIp?: string): LoginRateLimitKeys {
  return {
    email: hashBucket("EMAIL", email),
    ...(clientIp ? { ip: hashBucket("IP", clientIp) } : {}),
  };
}

function allBuckets(keys: LoginRateLimitKeys): string[] {
  return keys.ip ? [keys.email, keys.ip] : [keys.email];
}

export async function isLoginRateLimited(keys: LoginRateLimitKeys, now = new Date()): Promise<boolean> {
  await connectToDatabase();
  const blocked = await LoginAttemptModel.exists({
    bucketHash: { $in: allBuckets(keys) },
    blockedUntil: { $gt: now },
    expiresAt: { $gt: now },
  });

  return blocked !== null;
}

async function recordBucketFailure(
  bucketHash: string,
  scope: LoginAttemptScope,
  failureLimit: number,
  now: Date,
): Promise<boolean> {
  const windowStart = new Date(now.getTime() - loginWindowMs);
  const expiresAt = new Date(now.getTime() + loginWindowMs + lockoutMs);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const activeWindowRecord = await LoginAttemptModel.findOneAndUpdate(
      { bucketHash, windowStartedAt: { $gt: windowStart } },
      { $inc: { failureCount: 1 }, $set: { lastFailureAt: now, expiresAt } },
      { returnDocument: "after" },
    ).select("failureCount");

    if (activeWindowRecord) {
      if (activeWindowRecord.failureCount < failureLimit) {
        return false;
      }

      const blockedUntil = new Date(now.getTime() + lockoutMs);
      await LoginAttemptModel.updateOne(
        { bucketHash, windowStartedAt: { $gt: windowStart } },
        { $set: { blockedUntil, expiresAt: new Date(blockedUntil.getTime() + loginWindowMs) } },
      );
      return true;
    }

    try {
      const newWindowRecord = await LoginAttemptModel.findOneAndUpdate(
        { bucketHash, windowStartedAt: { $lte: windowStart } },
        {
          $set: {
            scope,
            windowStartedAt: now,
            failureCount: 1,
            lastFailureAt: now,
            blockedUntil: null,
            expiresAt,
          },
        },
        { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
      ).select("failureCount");

      if (newWindowRecord) {
        return newWindowRecord.failureCount >= failureLimit;
      }
    } catch (error) {
      if (toDatabaseError(error).code !== "DUPLICATE_KEY") {
        throw error;
      }
    }
  }

  throw new Error("Unable to atomically update login rate-limit state.");
}

export async function recordLoginFailure(keys: LoginRateLimitKeys, now = new Date()): Promise<boolean> {
  await connectToDatabase();
  const emailBlocked = await recordBucketFailure(keys.email, "EMAIL", EMAIL_LOGIN_FAILURE_LIMIT, now);
  const ipBlocked = keys.ip
    ? await recordBucketFailure(keys.ip, "IP", IP_LOGIN_FAILURE_LIMIT, now)
    : false;

  return emailBlocked || ipBlocked;
}

export async function clearLoginFailures(keys: LoginRateLimitKeys): Promise<void> {
  await connectToDatabase();
  await LoginAttemptModel.deleteMany({ bucketHash: { $in: allBuckets(keys) } });
}
