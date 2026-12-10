"use client";

import { useEffect, useRef } from "react";
import { hashKey, useQueryClient, type QueryClient } from "@tanstack/react-query";

export function isNextRedirectError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}

/**
 * Synchronizes fresh RSC-provided initialData into an already-populated TanStack Query cache
 * so soft navigations within staleTime do not serve stale cached data over newer SSR props.
 * Skips overwriting while a client mutation is in-flight.
 */
export function syncInitialDataToCache<TData>(
  queryClient: QueryClient,
  queryKey: readonly unknown[],
  initialData: TData,
  updatedAt?: number,
): boolean {
  if (queryClient.isMutating() > 0) return false;
  queryClient.setQueryData<TData>(queryKey, initialData, updatedAt !== undefined ? { updatedAt } : undefined);
  return true;
}

export function useSyncInitialData<TData>(
  queryKey: readonly unknown[],
  initialData: TData | undefined,
  initialDataUpdatedAt?: number,
): void {
  const queryClient = useQueryClient();
  const keyHash = hashKey(queryKey);
  const syncedRef = useRef<{ keyHash: string; data: TData } | null>(null);

  useEffect(() => {
    if (initialData === undefined) return;
    if (
      syncedRef.current &&
      syncedRef.current.keyHash === keyHash &&
      Object.is(syncedRef.current.data, initialData)
    ) {
      return;
    }
    syncedRef.current = { keyHash, data: initialData };
    syncInitialDataToCache(queryClient, queryKey, initialData, initialDataUpdatedAt);
    // queryKey content identity is tracked by keyHash.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, keyHash, initialData, initialDataUpdatedAt]);
}
