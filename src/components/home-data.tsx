import { getTranslations } from "next-intl/server";
import { ArchiveForm } from "@/app/archive-form";
import type { Folder } from "@/lib/archive/types";

export async function HomeDataView({ folders, selectedFolderId }: { folders: Folder[]; selectedFolderId: string | null }) {
  const t = await getTranslations("home");

  return (
    <>
      <p className="mb-3">{selectedFolderId ? t("introSelectedFolder") : t("introDefault")}</p>
      <div className="card archive-form">
        <div className="card-head">{t("cardTitle")}</div>
        <div className="card-body">
          <ArchiveForm folders={folders} folderId={selectedFolderId} returnTo={selectedFolderId ? `/library/${selectedFolderId}` : null} />
        </div>
      </div>
    </>
  );
}
