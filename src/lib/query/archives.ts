"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient, type UseMutationOptions } from "@tanstack/react-query";
import type { Archive, ArchiveCreationResult } from "@/lib/archive/types";
import { createArchiveApi, fetchArchiveDetail, type CreateArchiveInput } from "./api";
import { queryKeys } from "./keys";
import { useSyncInitialData } from "./sync";

export function useArchiveDetailQuery(
  id: string,
  initialData?: Archive,
  initialDataUpdatedAt?: number,
) {
  const queryKey = queryKeys.archives.detail(id);
  useSyncInitialData(queryKey, initialData, initialDataUpdatedAt);
  return useQuery({
    queryKey,
    queryFn: () => fetchArchiveDetail(id),
    initialData,
    initialDataUpdatedAt,
    enabled: Boolean(id),
  });
}

export function createArchiveMutationOptions(
  queryClient: QueryClient,
  mutationFn: (input: CreateArchiveInput) => Promise<ArchiveCreationResult> = createArchiveApi,
): UseMutationOptions<ArchiveCreationResult, Error, CreateArchiveInput> {
  return {
    mutationFn,
    onSuccess: (result, variables) => {
      queryClient.setQueryData<Archive>(queryKeys.archives.detail(result.archive.id), result.archive);
      void queryClient.invalidateQueries({ queryKey: queryKeys.folders.archives(variables.folderId) });
    },
  };
}

export function useCreateArchiveMutation() {
  const queryClient = useQueryClient();
  return useMutation(createArchiveMutationOptions(queryClient));
}
