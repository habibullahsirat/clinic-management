"use client";

import { SWRConfig } from "swr";
import { Toaster } from "sonner";
import { swrConfig } from "@/lib/DataFetch/config";

export function AppProviders({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <SWRConfig value={swrConfig}>
      {children}
      <Toaster position="top-right" richColors closeButton />
    </SWRConfig>
  );
}
