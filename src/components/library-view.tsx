import { getTranslations } from "next-intl/server";
import type { Folder } from "@/lib/archive/types";
import { LibraryClient } from "./library-client";

export async function LibraryView({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("library");

  return (
    <div className="page library-page">
      <div className="page-head">
        <div>
          <h1>{t("title")}</h1>
          <p>{t("subtitle")}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

export async function LibraryDataView({ folders, returnTo }: { folders: Folder[]; returnTo?: string }) {
  return <LibraryClient initialFolders={folders} returnTo={returnTo} />;
}
