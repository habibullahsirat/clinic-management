import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

type LoginSearchParams = Promise<{ returnTo?: string | string[] }>;

async function LoginFormWithReturn({ searchParams }: { searchParams: LoginSearchParams }) {
  const params = await searchParams;
  const candidate = typeof params.returnTo === "string" ? params.returnTo : "";
  const returnTo = /^\/accept-invitation\?token=[A-Za-z0-9_-]{43}$/.test(candidate) ? candidate : undefined;
  return <LoginForm returnTo={returnTo} />;
}

export default function LoginPage({ searchParams }: { searchParams: LoginSearchParams }) {
  return <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-slate-50"><p role="status" className="text-sm text-slate-600">Loading sign in...</p></main>}><LoginFormWithReturn searchParams={searchParams} /></Suspense>;
}
