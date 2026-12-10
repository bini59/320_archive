import type { PublicArchiveQuery } from "@/lib/archive/types";

export interface NormalizedPublicArchiveQuery {
  q: string;
  tag: string;
  page: number;
}

export function normalizePublicArchiveQuery(query: PublicArchiveQuery = {}): NormalizedPublicArchiveQuery {
  const q = query.q?.trim() ?? "";
  const tag = query.tag?.trim().normalize("NFKC").toLocaleLowerCase("und") ?? "";
  const page = typeof query.page === "number" && Number.isSafeInteger(query.page) && query.page > 0 ? query.page : 1;
  return { q, tag, page };
}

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
    lists: () => [...queryKeys.archives.all, "list"] as const,
    list: (query: PublicArchiveQuery = {}) => [...queryKeys.archives.lists(), normalizePublicArchiveQuery(query)] as const,
    details: () => [...queryKeys.archives.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.archives.details(), id] as const,
  },
} as const;
