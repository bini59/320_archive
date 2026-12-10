import type {
  Archive,
  ArchiveCreationResult,
  ArchiveVisibility,
  Folder,
  PublicArchiveQuery,
  PublicArchiveResult,
} from "@/lib/archive/types";
import { ApiError } from "./query-client";

export interface FolderArchivesPayload {
  folder: Folder;
  archives: Archive[];
}

export interface CreateArchiveInput {
  url: string;
  tags?: string;
  folderId: string;
  visibility?: ArchiveVisibility;
}

async function fetchJson<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  const payload = (await response.json().catch(() => null)) as
    | (Record<string, unknown> & { error?: string; code?: string })
    | null;

  if (!response.ok) {
    throw new ApiError(
      payload?.error ?? `Request failed with status ${response.status}`,
      response.status,
      payload?.code,
      payload ?? undefined,
    );
  }

  return payload as T;
}

export async function fetchFolders(): Promise<Folder[]> {
  const data = await fetchJson<{ folders: Folder[] }>("/api/folders");
  return data.folders;
}

export async function createFolderApi(name: string): Promise<Folder> {
  const data = await fetchJson<{ folder: Folder }>("/api/folders", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
  return data.folder;
}

export async function renameFolderApi(folderId: string, name: string): Promise<Folder> {
  const data = await fetchJson<{ folder: Folder }>(`/api/folders/${encodeURIComponent(folderId)}`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
  return data.folder;
}

export async function deleteFolderApi(folderId: string): Promise<{ deleted: true; id: string }> {
  return fetchJson<{ deleted: true; id: string }>(`/api/folders/${encodeURIComponent(folderId)}`, {
    method: "DELETE",
  });
}

export async function fetchFolderArchives(folderId: string): Promise<FolderArchivesPayload> {
  return fetchJson<FolderArchivesPayload>(`/api/folders/${encodeURIComponent(folderId)}`);
}

export async function fetchPublicArchives(query: PublicArchiveQuery = {}): Promise<PublicArchiveResult> {
  const params = new URLSearchParams();
  if (query.q?.trim()) params.set("q", query.q.trim());
  if (query.tag?.trim()) params.set("tag", query.tag.trim());
  if (query.page && query.page > 1) params.set("page", String(query.page));
  const qs = params.toString();
  return fetchJson<PublicArchiveResult>(qs ? `/api/archives?${qs}` : "/api/archives");
}

export async function fetchArchiveDetail(id: string): Promise<Archive> {
  const data = await fetchJson<{ archive: Archive }>(`/api/archives/${encodeURIComponent(id)}`);
  return data.archive;
}

export async function createArchiveApi(input: CreateArchiveInput): Promise<ArchiveCreationResult> {
  return fetchJson<ArchiveCreationResult>("/api/archives", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function setArchiveVisibilityApi(
  id: string,
  visibility: ArchiveVisibility,
): Promise<{ id: string; visibility: ArchiveVisibility }> {
  return fetchJson<{ id: string; visibility: ArchiveVisibility }>(`/api/archives/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ visibility }),
  });
}
