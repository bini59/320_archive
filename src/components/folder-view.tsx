import { getLocale } from "next-intl/server";
import type { Archive, Folder } from "@/lib/archive/types";
import { FolderArchivesClient } from "./folder-archives-client";

export { archiveTitle, formatArchiveDate } from "./folder-view-utils";

export function FolderView({ children }: { children: React.ReactNode }) {
  return <div className="page">{children}</div>;
}

export async function FolderDataView({ folder, archives }: { folder: Folder; archives: Archive[] }) {
  const locale = await getLocale();
  return <FolderArchivesClient initialArchives={archives} initialFolder={folder} locale={locale} />;
}
