import { authErrorResponse, authJson } from "@/lib/auth/http";
import { clearSessionCookie, getSessionCookie } from "@/lib/auth/cookies";
import { revokeSession } from "@/lib/auth/session";
import { validateRequestOrigin } from "@/lib/auth/validation";

export async function POST(request: Request): Promise<Response> {
  try {
    validateRequestOrigin(request);
  } catch (error) {
    return authErrorResponse(error);
  }

  let operationError: unknown;

  try {
    const token = await getSessionCookie();
    if (token) {
      await revokeSession(token);
    }
  } catch (error) {
    operationError = error;
  }

  try {
    await clearSessionCookie();
  } catch (error) {
    operationError ??= error;
  }

  if (operationError) {
    return authErrorResponse(operationError);
  }

  return authJson({ ok: true });
}
