import "server-only";

import { createHash, createHmac, randomBytes } from "node:crypto";
import { io } from "next/cache";
import { connectToDatabase } from "@/lib/mongodb";
import { SessionModel } from "@/lib/models/Session";
import { SESSION_DURATION_SECONDS } from "@/lib/auth/cookies";
import { getAuthSecret } from "@/lib/auth/config";

const activityUpdateIntervalMs = 5 * 60 * 1000;
const sessionTokenPattern = /^[A-Za-z0-9_-]{43}$/;

export interface NewSessionMetadata {
  userAgent?: string;
  clientIp?: string;
}

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function hashSensitiveValue(purpose: string, value: string): string {
  return createHmac("sha256", getAuthSecret()).update(`${purpose}:${value}`, "utf8").digest("hex");
}

export function isSessionExpired(expiresAt: Date, now = new Date()): boolean {
  return expiresAt.getTime() <= now.getTime();
}

export async function createSession(
  userId: string,
  metadata: NewSessionMetadata = {},
  now = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  await connectToDatabase();

  const token = generateSessionToken();
  const expiresAt = new Date(now.getTime() + SESSION_DURATION_SECONDS * 1000);
  const userAgent = metadata.userAgent?.slice(0, 512);

  await SessionModel.create({
    user: userId,
    tokenHash: hashSessionToken(token),
    expiresAt,
    lastActivityAt: now,
    ...(userAgent ? { userAgent } : {}),
    ...(metadata.clientIp ? { ipHash: hashSensitiveValue("session-ip", metadata.clientIp) } : {}),
  });

  return { token, expiresAt };
}

export async function findValidSession(token: string, now?: Date) {
  if (!sessionTokenPattern.test(token)) {
    return null;
  }

  // Session expiry must use the current request time, not a prerender-time value.
  // Keep the read inside the function so Next.js can defer it past prerendering.
  if (!now) {
    await io();
    now = new Date();
  }

  await connectToDatabase();
  const session = await SessionModel.findOne({
    tokenHash: hashSessionToken(token),
    expiresAt: { $gt: now },
  });

  if (!session || isSessionExpired(session.expiresAt, now)) {
    return null;
  }

  if (session.lastActivityAt.getTime() <= now.getTime() - activityUpdateIntervalMs) {
    await SessionModel.updateOne(
      {
        _id: session._id,
        expiresAt: { $gt: now },
        lastActivityAt: { $lte: new Date(now.getTime() - activityUpdateIntervalMs) },
      },
      { $set: { lastActivityAt: now } },
    );
  }

  return session;
}

export async function revokeSession(token: string): Promise<void> {
  if (!sessionTokenPattern.test(token)) {
    return;
  }

  await connectToDatabase();
  await SessionModel.deleteOne({ tokenHash: hashSessionToken(token) });
}
