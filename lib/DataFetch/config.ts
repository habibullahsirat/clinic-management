import type { SWRConfiguration } from "swr";
import { fetcher } from "@/lib/DataFetch/fetcher";

export const swrConfig: SWRConfiguration = {
  fetcher,
  revalidateOnFocus: true,
  revalidateOnReconnect: true,
  shouldRetryOnError: false,
  dedupingInterval: 5_000,
};
