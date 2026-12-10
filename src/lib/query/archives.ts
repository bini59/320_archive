"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient, type UseMutationOptions } from "@tanstack/react-query";
import type {
  Archive,
  ArchiveCreationResult,
  ArchiveVisibility,
  PublicArchiveQuery,
  PublicArchiveResult,
} from "@/lib/archive/types";
import {
  createArchiveApi,
  fetchArchiveDetail,
  fetchPublicArchives,
  setArchiveVisibilityApi,
  type CreateArchiveInput,
  type FolderArchivesPayload,
} from "./api";
import { queryKeys } from "./keys";
import { useSyncInitialData } from "./sync";

export function usePublicArchivesQuery(
  query: PublicArchiveQuery = {},
  initialData?: PublicArchiveResult,
  initialDataUpdatedAt?: number,
) {
  const queryKey = queryKeys.archives.list(query);
  useSyncInitialData(queryKey, initialData, initialDataUpdatedAt);
  return useQuery({
    queryKey,
    queryFn: () => fetchPublicArchives(query),
    initialData,
    initialDataUpdatedAt,
  });
}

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
      if (result.archive.visibility === "public") {
        void queryClient.invalidateQueries({ queryKey: queryKeys.archives.lists() });
      }
    },
  };
}

export function useCreateArchiveMutation() {
  const queryClient = useQueryClient();
  return useMutation(createArchiveMutationOptions(queryClient));
}

type SetArchiveVisibilityVariables = { id: string; visibility: ArchiveVisibility };
type SetArchiveVisibilityResult = { id: string; visibility: ArchiveVisibility };
type SetArchiveVisibilityContext = {
  previousFolder: FolderArchivesPayload | undefined;
  previousDetail: Archive | undefined;
  folderKey: ReturnType<typeof queryKeys.folders.archives> | null;
  detailKey: ReturnType<typeof queryKeys.archives.detail>;
};

export function setArchiveVisibilityMutationOptions(
  queryClient: QueryClient,
  folderId?: string,
  mutationFn: (variables: SetArchiveVisibilityVariables) => Promise<SetArchiveVisibilityResult> = ({
    id,
    visibility,
  }) => setArchiveVisibilityApi(id, visibility),
): UseMutationOptions<
  SetArchiveVisibilityResult,
  Error,
  SetArchiveVisibilityVariables,
  SetArchiveVisibilityContext
> {
  return {
    mutationFn,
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
  };
}

export function useSetArchiveVisibilityMutation(folderId?: string) {
  const queryClient = useQueryClient();
  return useMutation(setArchiveVisibilityMutationOptions(queryClient, folderId));
}
