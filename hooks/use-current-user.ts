"use client";

import useSWR from "swr";
import { isSafeUser, type SafeUser } from "@/types/auth";

async function fetchCurrentUser(): Promise<SafeUser | null> {
  const response = await fetch("/api/auth/me", {
    credentials: "same-origin",
    cache: "no-store",
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw new Error("Unable to retrieve the current user.");
  }

  const body: unknown = await response.json();
  if (typeof body !== "object" || body === null || !("user" in body) || !isSafeUser(body.user)) {
    throw new Error("The current user response is invalid.");
  }

  return body.user;
}

export function useCurrentUser() {
  return useSWR<SafeUser | null>("/api/auth/me", fetchCurrentUser, {
    shouldRetryOnError: false,
    revalidateOnFocus: true,
  });
}
