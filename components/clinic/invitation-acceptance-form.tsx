"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, LoaderCircle, LogOut, Mail, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";

interface InvitationAcceptanceProps {
  token: string;
  clinicName: string;
  email: string;
  accountExists: boolean;
  currentUserEmail: string | null;
}

function signInPath(token: string): string {
  return `/login?returnTo=${encodeURIComponent(`/accept-invitation?token=${token}`)}`;
}

export function InvitationAcceptanceForm(props: InvitationAcceptanceProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matchesUser = props.currentUserEmail?.toLowerCase() === props.email.toLowerCase();

  async function send(payload: Record<string, string>) {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/invitations/accept", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, token: props.token }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "Invitation could not be accepted.";
        setError(message);
        toast.error(message);
        return;
      }
      setAccepted(true);
      toast.success("Clinic invitation accepted.");
    } catch {
      const message = "Invitation could not be accepted. Please try again.";
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  async function signOutAndContinue() {
    setPending(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      if (!response.ok) throw new Error("Sign out was not confirmed.");
      router.replace(props.accountExists ? signInPath(props.token) : `/accept-invitation?token=${props.token}`);
      router.refresh();
    } catch {
      setError("Sign out could not be confirmed. Please sign out, then open this invitation with the invited account.");
    } finally {
      setPending(false);
    }
  }

  if (accepted) {
    return <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5"><CheckCircle2 aria-hidden="true" className="size-6 text-emerald-700" /><h2 className="mt-3 font-semibold text-emerald-950">Invitation accepted</h2><p className="mt-2 text-sm leading-6 text-emerald-900">Your owner membership for {props.clinicName} is active. Sign in with {props.email} to access MediFlow.</p><Link href="/login" className="mt-4 inline-flex h-10 items-center rounded-lg bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900">Sign in</Link></div>;
  }

  if (props.currentUserEmail && !matchesUser) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3"><Mail aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-teal-800" /><div className="min-w-0"><h2 className="font-semibold text-slate-900">{props.accountExists ? "Sign in with the invited account" : "Continue with the invited email"}</h2><p className="mt-2 break-all text-sm leading-6 text-slate-600">This browser is signed in as {props.currentUserEmail}. The invitation is for {props.email}.{props.accountExists ? " Sign in with the invited account to accept it." : " Sign out to create the invited account."}</p></div></div>
        <button type="button" disabled={pending} onClick={() => void signOutAndContinue()} className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">{pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <LogOut aria-hidden="true" className="size-4" />} Sign out and continue</button>
        {error ? <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p> : null}
      </div>
    );
  }

  if (props.accountExists && matchesUser) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3"><ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-teal-800" /><div><h2 className="font-semibold text-slate-900">Accept as {props.email}</h2><p className="mt-2 text-sm leading-6 text-slate-600">Your signed-in account matches this invitation. Accepting creates an active OWNER membership for this clinic.</p></div></div>
        {error ? <p role="alert" className="mt-4 text-sm text-rose-700">{error}</p> : null}
        <button type="button" disabled={pending} onClick={() => void send({})} className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900 disabled:cursor-wait disabled:opacity-60">{pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}Accept invitation</button>
      </div>
    );
  }

  return (
    <form onSubmit={(event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      const password = String(values.get("password") ?? "");
      if (password !== String(values.get("confirmPassword") ?? "")) {
        setError("The passwords do not match.");
        return;
      }
      void send({ firstName: String(values.get("firstName") ?? ""), lastName: String(values.get("lastName") ?? ""), password });
    }} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" noValidate>
      <div className="flex items-start gap-3"><UserRound aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-teal-800" /><div><h2 className="font-semibold text-slate-900">Create your account</h2><p className="mt-2 break-all text-sm leading-6 text-slate-600">You’ll create an account for {props.email} and become the initial owner of {props.clinicName}.</p></div></div>
      <div className="grid gap-4 sm:grid-cols-2"><label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">First name</span><input name="firstName" autoComplete="given-name" required maxLength={100} className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label><label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Last name</span><input name="lastName" autoComplete="family-name" required maxLength={100} className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label></div>
      <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Create password</span><input name="password" type="password" autoComplete="new-password" required minLength={12} className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /><span className="mt-1 block text-xs text-slate-500">Use at least 12 characters. Passwords are securely hashed before storage.</span></label>
      <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Confirm password</span><input name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
      {error ? <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
      <button type="submit" disabled={pending} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60">{pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}Create account and accept</button>
    </form>
  );
}
