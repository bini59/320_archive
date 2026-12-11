export const queryKeys = {
  folders: {
    all: ["folders"] as const,
    list: () => [...queryKeys.folders.all, "list"] as const,
    details: () => [...queryKeys.folders.all, "detail"] as const,
    detail: (folderId: string) => [...queryKeys.folders.details(), folderId] as const,
    archives: (folderId: string) => [...queryKeys.folders.detail(folderId), "archives"] as const,
  },
  archives: {
    all: ["archives"] as const,
    details: () => [...queryKeys.archives.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.archives.details(), id] as const,
  },
} as const;
