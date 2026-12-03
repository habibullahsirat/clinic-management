import { authErrorResponse, authJson } from "@/lib/auth/http";
import { clearLoginFailures, createLoginRateLimitKeys, isLoginRateLimited, recordLoginFailure } from "@/lib/auth/rate-limit";
import { createSession, revokeSession } from "@/lib/auth/session";
import { getSessionCookie, setSessionCookie } from "@/lib/auth/cookies";
import { validateLoginInput, validateRequestOrigin, getTrustedClientIp } from "@/lib/auth/validation";
import { verifyPasswordOrDummy } from "@/lib/auth/password";
import { toSafeUser } from "@/lib/auth/auth";
import { UserModel } from "@/lib/models/user";
import { connectToDatabase } from "@/lib/mongodb";

const maximumLoginBodyBytes = 16_384;

async function readLoginBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing login request body.");

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maximumLoginBodyBytes) {
        await reader.cancel();
        throw new Error("Login request body exceeds the allowed size.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

export async function POST(request: Request): Promise<Response> {
  try {
    validateRequestOrigin(request);

    const contentType = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
    if (contentType !== "application/json") {
      return authJson({ error: "The submitted information is invalid." }, 400);
    }

    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > maximumLoginBodyBytes) {
      return authJson({ error: "The submitted information is invalid." }, 400);
    }

    let body: unknown;
    try {
      body = await readLoginBody(request);
    } catch {
      return authJson({ error: "The submitted information is invalid." }, 400);
    }

    const input = validateLoginInput(body);
    if (!input) {
      return authJson({ error: "The submitted information is invalid." }, 400);
    }

    await connectToDatabase();
    const clientIp = getTrustedClientIp(request);
    const rateLimitKeys = createLoginRateLimitKeys(input.email, clientIp);

    if (await isLoginRateLimited(rateLimitKeys)) {
      return authJson({ error: "Too many sign-in attempts. Try again later." }, 429);
    }

    const user = await UserModel.findOne({ email: input.email }).select("+passwordHash");
    const passwordMatches = await verifyPasswordOrDummy(input.password, user?.passwordHash ?? null);

    if (!user || !user.isActive || !passwordMatches) {
      const rateLimited = await recordLoginFailure(rateLimitKeys);
      return rateLimited
        ? authJson({ error: "Too many sign-in attempts. Try again later." }, 429)
        : authJson({ error: "Invalid email or password." }, 401);
    }

    const previousToken = await getSessionCookie();
    if (previousToken) await revokeSession(previousToken);

    await clearLoginFailures(rateLimitKeys);
    const now = new Date();
    await UserModel.updateOne({ _id: user._id, isActive: true }, { $set: { lastLoginAt: now } });

    const session = await createSession(user._id.toString(), {
      userAgent: request.headers.get("user-agent") ?? undefined,
      clientIp,
    }, now);

    try {
      await setSessionCookie(session.token);
    } catch (error) {
      await revokeSession(session.token);
      throw error;
    }

    return authJson({ user: toSafeUser(user) });
  } catch (error) {
    return authErrorResponse(error);
  }
}
