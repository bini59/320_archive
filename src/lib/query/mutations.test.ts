import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Archive, Folder } from "@/lib/archive/types";
import type { FolderArchivesPayload } from "./api";
import { createArchiveMutationOptions, setArchiveVisibilityMutationOptions } from "./archives";
import { createFolderMutationOptions, deleteFolderMutationOptions, renameFolderMutationOptions } from "./folders";
import { queryKeys } from "./keys";
import { createQueryClient } from "./query-client";
import { isNextRedirectError, syncInitialDataToCache } from "./sync";

const FOLDER_1: Folder = {
  id: "f1",
  ownerId: "u1",
  name: "Reading",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const FOLDER_2: Folder = {
  id: "f2",
  ownerId: "u1",
  name: "Work",
  createdAt: "2026-01-02T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

const ARCHIVE_1: Archive = {
  id: "a1",
  originalUrl: "https://example.com/1",
  normalizedUrl: "https://example.com/1",
  status: "saved",
  visibility: "private",
  ownerId: "u1",
  folderId: "f1",
  createdAt: "2026-01-01T00:00:00.000Z",
  failureCode: null,
  failureMessage: null,
  tags: [],
  snapshot: null,
};

describe("query mutations and cache sync", () => {
  let queryClient: ReturnType<typeof createQueryClient>;

  beforeEach(() => {
    queryClient = createQueryClient();
  });

  afterEach(() => {
    queryClient.clear();
  });

  it("createFolderMutationOptions optimistically appends, replaces on success, and rolls back on error", async () => {
    queryClient.setQueryData<Folder[]>(queryKeys.folders.list(), [FOLDER_1]);
    const options = createFolderMutationOptions(queryClient);

    const context = await options.onMutate?.("  New Folder  ", {} as never);
    const optimisticList = queryClient.getQueryData<Folder[]>(queryKeys.folders.list());
    expect(optimisticList).toHaveLength(2);
    expect(optimisticList?.[1]?.id).toMatch(/^optimistic-/);
    expect(optimisticList?.[1]?.name).toBe("New Folder");

    // Rollback on error restores exact previous list.
    options.onError?.(new Error("boom"), "  New Folder  ", context, {} as never);
    expect(queryClient.getQueryData<Folder[]>(queryKeys.folders.list())).toEqual([FOLDER_1]);

    // Re-apply optimistic and reconcile on success.
    const nextContext = await options.onMutate?.("Work", {} as never);
    expect(nextContext).toBeDefined();
    options.onSuccess?.(FOLDER_2, "Work", nextContext!, {} as never);
    expect(queryClient.getQueryData<Folder[]>(queryKeys.folders.list())).toEqual([FOLDER_1, FOLDER_2]);
  });

  it("renameFolderMutationOptions optimistically updates list and detail and rolls back on error", async () => {
    queryClient.setQueryData<Folder[]>(queryKeys.folders.list(), [FOLDER_1, FOLDER_2]);
    queryClient.setQueryData<FolderArchivesPayload>(queryKeys.folders.archives("f1"), {
      folder: FOLDER_1,
      archives: [ARCHIVE_1],
    });
    const options = renameFolderMutationOptions(queryClient);

    const context = await options.onMutate?.({ folderId: "f1", name: "  Books  " }, {} as never);
    expect(queryClient.getQueryData<Folder[]>(queryKeys.folders.list())?.[0]?.name).toBe("Books");
    expect(queryClient.getQueryData<FolderArchivesPayload>(queryKeys.folders.archives("f1"))?.folder.name).toBe("Books");

    options.onError?.(new Error("conflict"), { folderId: "f1", name: "Books" }, context, {} as never);
    expect(queryClient.getQueryData<Folder[]>(queryKeys.folders.list())?.[0]?.name).toBe("Reading");
    expect(queryClient.getQueryData<FolderArchivesPayload>(queryKeys.folders.archives("f1"))?.folder.name).toBe("Reading");
  });

  it("deleteFolderMutationOptions optimistically removes folder, rolls back on error, and cleans detail on success", async () => {
    queryClient.setQueryData<Folder[]>(queryKeys.folders.list(), [FOLDER_1, FOLDER_2]);
    queryClient.setQueryData<FolderArchivesPayload>(queryKeys.folders.archives("f1"), {
      folder: FOLDER_1,
      archives: [ARCHIVE_1],
    });
    const options = deleteFolderMutationOptions(queryClient);

    const context = await options.onMutate?.("f1", {} as never);
    expect(queryClient.getQueryData<Folder[]>(queryKeys.folders.list())).toEqual([FOLDER_2]);

    options.onError?.(new Error("failed"), "f1", context, {} as never);
    expect(queryClient.getQueryData<Folder[]>(queryKeys.folders.list())).toEqual([FOLDER_1, FOLDER_2]);

    const nextContext = await options.onMutate?.("f1", {} as never);
    expect(nextContext).toBeDefined();
    options.onSuccess?.({ deleted: true, id: "f1" }, "f1", nextContext!, {} as never);
    expect(queryClient.getQueryData(queryKeys.folders.archives("f1"))).toBeUndefined();
  });

  it("setArchiveVisibilityMutationOptions optimistically updates folder archives and detail and rolls back on error", async () => {
    queryClient.setQueryData<FolderArchivesPayload>(queryKeys.folders.archives("f1"), {
      folder: FOLDER_1,
      archives: [ARCHIVE_1],
    });
    queryClient.setQueryData<Archive>(queryKeys.archives.detail("a1"), ARCHIVE_1);
    const options = setArchiveVisibilityMutationOptions(queryClient, "f1");

    const context = await options.onMutate?.({ id: "a1", visibility: "public" }, {} as never);
    expect(queryClient.getQueryData<FolderArchivesPayload>(queryKeys.folders.archives("f1"))?.archives[0]?.visibility).toBe("public");
    expect(queryClient.getQueryData<Archive>(queryKeys.archives.detail("a1"))?.visibility).toBe("public");

    options.onError?.(new Error("network"), { id: "a1", visibility: "public" }, context, {} as never);
    expect(queryClient.getQueryData<FolderArchivesPayload>(queryKeys.folders.archives("f1"))?.archives[0]?.visibility).toBe("private");
    expect(queryClient.getQueryData<Archive>(queryKeys.archives.detail("a1"))?.visibility).toBe("private");
  });

  it("createArchiveMutationOptions caches detail and invalidates folder and public lists", () => {
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const options = createArchiveMutationOptions(queryClient);
    const publicArchive: Archive = { ...ARCHIVE_1, visibility: "public" };

    options.onSuccess?.(
      { archive: publicArchive, created: true },
      { url: publicArchive.originalUrl, folderId: "f1", visibility: "public" },
      undefined,
      {} as never,
    );

    expect(queryClient.getQueryData<Archive>(queryKeys.archives.detail("a1"))).toEqual(publicArchive);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.folders.archives("f1") });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.archives.lists() });
  });

  it("syncInitialDataToCache updates an already-cached query within staleTime unless a mutation is in-flight", () => {
    const key = queryKeys.folders.archives("f1");
    queryClient.setQueryData<FolderArchivesPayload>(key, { folder: FOLDER_1, archives: [] });

    const freshPayload: FolderArchivesPayload = { folder: FOLDER_1, archives: [ARCHIVE_1] };
    expect(syncInitialDataToCache(queryClient, key, freshPayload)).toBe(true);
    expect(queryClient.getQueryData<FolderArchivesPayload>(key)).toEqual(freshPayload);

    vi.spyOn(queryClient, "isMutating").mockReturnValue(1);
    expect(syncInitialDataToCache(queryClient, key, { folder: FOLDER_1, archives: [] })).toBe(false);
    expect(queryClient.getQueryData<FolderArchivesPayload>(key)).toEqual(freshPayload);
  });

  it("isNextRedirectError detects Next.js redirect errors only", () => {
    expect(isNextRedirectError({ digest: "NEXT_REDIRECT;replace;/archives?deleted=1;303;" })).toBe(true);
    expect(isNextRedirectError(new Error("normal error"))).toBe(false);
    expect(isNextRedirectError(null)).toBe(false);
  });
});
