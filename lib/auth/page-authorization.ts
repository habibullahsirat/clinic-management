import "server-only";

import { notFound, redirect } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/auth/authorization";
import { AuthError } from "@/lib/auth/errors";

export async function requirePlatformAdminPage() {
  try {
    return await requirePlatformAdmin();
  } catch (error) {
    if (error instanceof AuthError && error.code === "UNAUTHENTICATED") redirect("/login");
    if (error instanceof AuthError && error.code === "FORBIDDEN") notFound();
    throw error;
  }
}
