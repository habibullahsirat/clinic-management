"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { useCurrentUser } from "@/hooks/use-current-user";

interface LogoutButtonProps {
  appearance?: "default" | "sidebar" | "menu" | "icon";
}

const appearanceClasses: Record<NonNullable<LogoutButtonProps["appearance"]>, string> = {
  default: "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50",
  sidebar: "mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900",
  menu: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900",
  icon: "inline-flex size-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900",
};

export function LogoutButton({ appearance = "default" }: LogoutButtonProps) {
  const router = useRouter();
  const { mutate } = useCurrentUser();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function logout() {
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });

      if (!response.ok) {
        toast.error("Unable to confirm sign out. Please try again.");
        return;
      }

      await mutate(null, { revalidate: false });
      toast.success("You are signed out.");
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("Unable to complete sign out. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <button
      type="button"
      onClick={logout}
      disabled={isSubmitting}
      aria-label={appearance === "icon" ? "Sign out" : undefined}
      title={appearance === "icon" ? "Sign out" : undefined}
      className={`transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60 ${appearanceClasses[appearance]}`}
    >
      {isSubmitting ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <LogOut aria-hidden="true" className="size-4" />}
      {appearance !== "icon" ? "Sign out" : <span className="sr-only">Sign out</span>}
    </button>
  );
}
