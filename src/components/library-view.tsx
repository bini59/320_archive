import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { createFolderAction } from "@/app/actions";
import { BoxIcon } from "@/app/icons";
import type { Folder } from "@/lib/archive/types";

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
  const t = await getTranslations("library");

  return (
    <>
      <div className="card">
        <div className="card-head">{t("newFolderCard")}</div>
        <div className="card-body">
          <form action={createFolderAction} className="form-row">
            {returnTo === "/app" || returnTo === "/" ? <input name="returnTo" type="hidden" value="/app" /> : null}
            <label className="field">
              <span className="field-label">{t("newFolderLabel")}</span>
              <input className="input" name="name" placeholder={t("newFolderPlaceholder")} maxLength={100} required />
            </label>
            <button className="btn" type="submit">{t("createFolder")}</button>
          </form>
        </div>
      </div>
      <section aria-labelledby="folder-heading" className="folder-section">
        <div className="section-heading">
          <h2 id="folder-heading">{t("foldersHeading")}</h2>
          <span className="muted nums">{t("count", { count: folders.length })}</span>
        </div>
        {folders.length ? (
          <div className="folder-grid library-folder-grid">
            {folders.map((folder) => (
              <Link className="folder-card library-folder-card" href={`/library/${folder.id}`} key={folder.id}>
                <span className="folder-icon"><BoxIcon size={20} /></span>
                <span className="folder-name">{folder.name}</span>
                <span className="folder-arrow" aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="card empty library-empty-state">
            <span className="empty-mark"><BoxIcon size={17} /></span>
            <strong>{t("emptyTitle")}</strong>
            <p>{t("emptyDescription")}</p>
          </div>
        )}
      </section>
    </>
  );
}
