import type { ReactNode } from "react";
import { Suspense } from "react";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { AuthError } from "@/lib/auth/errors";
import { requirePlatformAdmin } from "@/lib/auth/authorization";
import type { SafeUser } from "@/types/auth";

async function PlatformAdminGate({ children }: { children: ReactNode }) {
  await io();

  let user: SafeUser;
  try {
    user = await requirePlatformAdmin();
  } catch (error) {
    if (error instanceof AuthError && error.code === "UNAUTHENTICATED") {
      redirect("/login");
    }

    if (error instanceof AuthError && error.code === "FORBIDDEN") {
      notFound();
    }

    throw error;
  }

  return <AdminShell user={user}>{children}</AdminShell>;
}

function AdminRouteFallback() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
      <p className="text-sm text-slate-600" role="status">Checking secure access...</p>
    </main>
  );
}

export default function AdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Suspense fallback={<AdminRouteFallback />}>
      <PlatformAdminGate>{children}</PlatformAdminGate>
    </Suspense>
  );
}
