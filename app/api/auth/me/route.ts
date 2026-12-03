import { authErrorResponse, authJson } from "@/lib/auth/http";
import { getCurrentUser } from "@/lib/auth/auth";
import { connection } from "next/server";

export async function GET(): Promise<Response> {
  await connection();
  try {
    const user = await getCurrentUser();

    if (!user) {
      return authJson({ error: "Authentication is required." }, 401);
    }

    return authJson({ user });
  } catch (error) {
    return authErrorResponse(error);
  }
}
