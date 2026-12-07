"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  LoaderCircle,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserRoundPlus,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type {
  ClinicInvitationSummary,
  ClinicOwnerSummary,
} from "@/types/clinic";

export function OwnerInvitationPanel({
  clinicId,
  isActive,
  owner,
  invitation,
}: {
  clinicId: string;
  isActive: boolean;
  owner: ClinicOwnerSummary | null;
  invitation: ClinicInvitationSummary | null;
}) {
  const router = useRouter();
  const [email, setEmail] = useState(invitation?.email ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/clinics/${clinicId}/invitations`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, replaceExisting: Boolean(invitation) }),
        },
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Invitation could not be created.";
        setError(message);
        toast.error(message);
        return;
      }
      if (
        typeof result === "object" &&
        result !== null &&
        "emailDelivery" in result &&
        result.emailDelivery === "sent"
      ) {
        toast.success("Owner invitation sent.");
      } else {
        toast.warning(
          "Invitation saved, but email delivery failed. Check the server diagnostic, resolve the problem, then issue a fresh invitation.",
        );
      }
      router.refresh();
    } catch {
      const message = "Invitation could not be sent. Please try again.";
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  async function revoke() {
    if (!invitation?.id) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/clinics/${clinicId}/invitations/${invitation.id}`,
        { method: "DELETE", credentials: "same-origin" },
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Invitation could not be revoked.";
        setError(message);
        toast.error(message);
        return;
      }
      setEmail("");
      toast.success("Invitation revoked.");
      router.refresh();
    } catch {
      toast.error("Invitation could not be revoked. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      aria-labelledby="owner-invitation-title"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-100">
          <ShieldCheck aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <h2
            id="owner-invitation-title"
            className="font-semibold text-slate-900"
          >
            Clinic owner
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-500">
            An owner can access only this clinic through an active membership.
          </p>
        </div>
      </div>
      {owner ? (
        <div className="mt-5 flex min-w-0 items-start gap-3 rounded-xl bg-slate-50 p-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-teal-100 text-sm font-semibold text-teal-900">
            {owner.name
              .split(/\s+/)
              .map((part) => part[0])
              .join("")
              .slice(0, 2)
              .toUpperCase() || "OW"}
          </span>
          <div className="min-w-0">
            <p className="break-words text-sm font-semibold text-slate-900">
              {owner.name}
            </p>
            <p className="mt-0.5 break-all text-sm text-slate-600">
              {owner.email}
            </p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <span
                className={`size-1.5 rounded-full ${owner.status === "ACTIVE" ? "bg-emerald-500" : owner.status === "INVITED" ? "bg-amber-500" : "bg-slate-400"}`}
              />
              {owner.status.toLowerCase()} membership
            </p>
          </div>
        </div>
      ) : invitation ? (
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex min-w-0 items-start gap-3">
            <Mail
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-amber-800"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">
                Invitation{" "}
                {invitation.status === "EXPIRED"
                  ? "expired"
                  : invitation.deliveryStatus === "SENT"
                    ? "sent"
                    : invitation.deliveryStatus === "FAILED"
                      ? "email not sent"
                      : "pending"}
              </p>
              <p className="mt-1 break-all text-sm text-slate-700">
                {invitation.email}
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-600">
                Expires{" "}
                <time dateTime={invitation.expiresAt}>
                  {new Date(invitation.expiresAt).toISOString()}
                </time>
                .
              </p>
              {invitation.deliveryStatus === "FAILED" ? (
                <p className="mt-2 text-xs leading-5 text-amber-900">
                  The invitation is safely stored, but no email was sent. A new
                  invitation will replace this one.
                </p>
              ) : null}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pending || !isActive}
              onClick={() => {
                const form = document.getElementById("owner-invite-form");
                if (form instanceof HTMLFormElement) form.requestSubmit();
              }}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-teal-800 px-3 text-xs font-semibold text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-3.5 animate-spin"
                />
              ) : (
                <RefreshCw aria-hidden="true" className="size-3.5" />
              )}{" "}
              Re-invite
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => void revoke()}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <XCircle aria-hidden="true" className="size-3.5" /> Revoke
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
          No owner membership or pending invitation.
        </p>
      )}
      {!owner ? (
        <form id="owner-invite-form" onSubmit={send} className="mt-5 space-y-3">
          {invitation ? (
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                Invite another owner email
              </span>
              <input
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
              />
            </label>
          ) : (
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                Owner email address
              </span>
              <input
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="owner@clinic.com"
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
              />
            </label>
          )}
          {!invitation ? (
            <button
              type="submit"
              disabled={pending || !isActive}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
              ) : (
                <UserRoundPlus aria-hidden="true" className="size-4" />
              )}{" "}
              Send owner invitation
            </button>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-rose-700">
              {error}
            </p>
          ) : null}
          {!isActive ? (
            <p className="text-xs text-slate-500">
              Activate this clinic before issuing an invitation.
            </p>
          ) : null}
        </form>
      ) : null}
    </section>
  );
}
