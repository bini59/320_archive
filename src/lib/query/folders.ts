"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient, type UseMutationOptions } from "@tanstack/react-query";
import type { Folder } from "@/lib/archive/types";
import {
  createFolderApi,
  deleteFolderApi,
  fetchFolderArchives,
  fetchFolders,
  renameFolderApi,
  type FolderArchivesPayload,
} from "./api";
import { queryKeys } from "./keys";
import { useSyncInitialData } from "./sync";

export function useFoldersQuery(initialData?: Folder[], initialDataUpdatedAt?: number) {
  const queryKey = queryKeys.folders.list();
  useSyncInitialData(queryKey, initialData, initialDataUpdatedAt);
  return useQuery({
    queryKey,
    queryFn: fetchFolders,
    initialData,
    initialDataUpdatedAt,
  });
}

export function useFolderArchivesQuery(
  folderId: string,
  initialData?: FolderArchivesPayload,
  initialDataUpdatedAt?: number,
) {
  const queryKey = queryKeys.folders.archives(folderId);
  useSyncInitialData(queryKey, initialData, initialDataUpdatedAt);
  return useQuery({
    queryKey,
    queryFn: () => fetchFolderArchives(folderId),
    initialData,
    initialDataUpdatedAt,
    enabled: Boolean(folderId),
  });
}

type CreateFolderContext = { previous: Folder[] | undefined; optimisticId: string };

export function createFolderMutationOptions(
  queryClient: QueryClient,
  mutationFn: (name: string) => Promise<Folder> = createFolderApi,
): UseMutationOptions<Folder, Error, string, CreateFolderContext> {
  return {
    mutationFn,
    onMutate: async (rawName) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.folders.list() });
      const previous = queryClient.getQueryData<Folder[]>(queryKeys.folders.list());
      const now = new Date().toISOString();
      const optimisticFolder: Folder = {
        id: `optimistic-${Date.now()}`,
        ownerId: previous?.[0]?.ownerId ?? "",
        name: rawName.trim(),
        createdAt: now,
        updatedAt: now,
      };
      if (previous) {
        queryClient.setQueryData<Folder[]>(queryKeys.folders.list(), [...previous, optimisticFolder]);
      }
      return { previous, optimisticId: optimisticFolder.id };
    },
    onError: (_error, _name, context) => {
      if (context?.previous) {
        queryClient.setQueryData<Folder[]>(queryKeys.folders.list(), context.previous);
      }
    },
    onSuccess: (created, _name, context) => {
      queryClient.setQueryData<Folder[]>(queryKeys.folders.list(), (current) => {
        if (!current) return [created];
        if (context?.optimisticId && current.some((item) => item.id === context.optimisticId)) {
          return current.map((item) => (item.id === context.optimisticId ? created : item));
        }
        return current.some((item) => item.id === created.id) ? current : [...current, created];
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.folders.all });
    },
  };
}

export function useCreateFolderMutation() {
  const queryClient = useQueryClient();
  return useMutation(createFolderMutationOptions(queryClient));
}

type RenameFolderVariables = { folderId: string; name: string };
type RenameFolderContext = {
  previousList: Folder[] | undefined;
  previousDetail: FolderArchivesPayload | undefined;
  folderId: string;
};

export function renameFolderMutationOptions(
  queryClient: QueryClient,
  mutationFn: (variables: RenameFolderVariables) => Promise<Folder> = ({ folderId, name }) =>
    renameFolderApi(folderId, name),
): UseMutationOptions<Folder, Error, RenameFolderVariables, RenameFolderContext> {
  return {
    mutationFn,
    onMutate: async ({ folderId, name }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.folders.all });
      const previousList = queryClient.getQueryData<Folder[]>(queryKeys.folders.list());
      const previousDetail = queryClient.getQueryData<FolderArchivesPayload>(queryKeys.folders.archives(folderId));
      const trimmed = name.trim();

      if (previousList) {
        queryClient.setQueryData<Folder[]>(
          queryKeys.folders.list(),
          previousList.map((folder) => (folder.id === folderId ? { ...folder, name: trimmed } : folder)),
        );
      }
      if (previousDetail) {
        queryClient.setQueryData<FolderArchivesPayload>(queryKeys.folders.archives(folderId), {
          ...previousDetail,
          folder: { ...previousDetail.folder, name: trimmed },
        });
      }

      return { previousList, previousDetail, folderId };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousList) {
        queryClient.setQueryData<Folder[]>(queryKeys.folders.list(), context.previousList);
      }
      if (context?.previousDetail) {
        queryClient.setQueryData<FolderArchivesPayload>(
          queryKeys.folders.archives(context.folderId),
          context.previousDetail,
        );
      }
    },
    onSettled: (_data, _error, variables) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.folders.list() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.folders.detail(variables.folderId) });
    },
  };
}

export function useRenameFolderMutation() {
  const queryClient = useQueryClient();
  return useMutation(renameFolderMutationOptions(queryClient));
}

type DeleteFolderResult = { deleted: true; id: string };
type DeleteFolderContext = { previous: Folder[] | undefined };

export function deleteFolderMutationOptions(
  queryClient: QueryClient,
  mutationFn: (folderId: string) => Promise<DeleteFolderResult> = deleteFolderApi,
): UseMutationOptions<DeleteFolderResult, Error, string, DeleteFolderContext> {
  return {
    mutationFn,
    onMutate: async (folderId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.folders.list() });
      const previous = queryClient.getQueryData<Folder[]>(queryKeys.folders.list());
      if (previous) {
        queryClient.setQueryData<Folder[]>(
          queryKeys.folders.list(),
          previous.filter((folder) => folder.id !== folderId),
        );
      }
      return { previous };
    },
    onError: (_error, _folderId, context) => {
      if (context?.previous) {
        queryClient.setQueryData<Folder[]>(queryKeys.folders.list(), context.previous);
      }
    },
    onSuccess: (_data, folderId) => {
      queryClient.removeQueries({ queryKey: queryKeys.folders.detail(folderId) });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.folders.list() });
    },
  };
}

export function useDeleteFolderMutation() {
  const queryClient = useQueryClient();
  return useMutation(deleteFolderMutationOptions(queryClient));
}
