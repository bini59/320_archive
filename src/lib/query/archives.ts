"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Archive, ArchiveVisibility, PublicArchiveQuery, PublicArchiveResult } from "@/lib/archive/types";
import {
  createArchiveApi,
  fetchArchiveDetail,
  fetchPublicArchives,
  setArchiveVisibilityApi,
  type CreateArchiveInput,
  type FolderArchivesPayload,
} from "./api";
import { queryKeys } from "./keys";

export function usePublicArchivesQuery(query: PublicArchiveQuery = {}, initialData?: PublicArchiveResult) {
  return useQuery({
    queryKey: queryKeys.archives.list(query),
    queryFn: () => fetchPublicArchives(query),
    initialData,
  });
}

export function useArchiveDetailQuery(id: string, initialData?: Archive) {
  return useQuery({
    queryKey: queryKeys.archives.detail(id),
    queryFn: () => fetchArchiveDetail(id),
    initialData,
    enabled: Boolean(id),
  });
}

export function useCreateArchiveMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateArchiveInput) => createArchiveApi(input),
    onSuccess: (result, variables) => {
      queryClient.setQueryData<Archive>(queryKeys.archives.detail(result.archive.id), result.archive);
      void queryClient.invalidateQueries({ queryKey: queryKeys.folders.archives(variables.folderId) });
      if (result.archive.visibility === "public") {
        void queryClient.invalidateQueries({ queryKey: queryKeys.archives.lists() });
      }
    },
  });
}

export function useSetArchiveVisibilityMutation(folderId?: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, visibility }: { id: string; visibility: ArchiveVisibility }) =>
      setArchiveVisibilityApi(id, visibility),
    onMutate: async ({ id, visibility }) => {
      const folderKey = folderId ? queryKeys.folders.archives(folderId) : null;
      const detailKey = queryKeys.archives.detail(id);

      if (folderKey) await queryClient.cancelQueries({ queryKey: folderKey });
      await queryClient.cancelQueries({ queryKey: detailKey });

      const previousFolder = folderKey ? queryClient.getQueryData<FolderArchivesPayload>(folderKey) : undefined;
      const previousDetail = queryClient.getQueryData<Archive>(detailKey);

      if (folderKey && previousFolder) {
        queryClient.setQueryData<FolderArchivesPayload>(folderKey, {
          ...previousFolder,
          archives: previousFolder.archives.map((archive) =>
            archive.id === id ? { ...archive, visibility } : archive,
          ),
        });
      }

      if (previousDetail) {
        queryClient.setQueryData<Archive>(detailKey, { ...previousDetail, visibility });
      }

      return { previousFolder, previousDetail, folderKey, detailKey };
    },
    onError: (_error, _variables, context) => {
      if (context?.folderKey && context.previousFolder) {
        queryClient.setQueryData<FolderArchivesPayload>(context.folderKey, context.previousFolder);
      }
      if (context?.detailKey && context.previousDetail) {
        queryClient.setQueryData<Archive>(context.detailKey, context.previousDetail);
      }
    },
    onSettled: (_data, _error, variables) => {
      if (folderId) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.folders.archives(folderId) });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.archives.detail(variables.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.archives.lists() });
    },
  });
}
