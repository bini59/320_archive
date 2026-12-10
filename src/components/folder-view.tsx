import { getLocale, getTranslations } from "next-intl/server";
import { setArchiveVisibilityAction } from "@/app/actions";
import type { Archive, Folder } from "@/lib/archive/types";

const DATE_LOCALES: Record<string, string> = {
  en: "en-US",
  ko: "ko-KR",
  ja: "ja-JP",
  zh: "zh-CN",
};

export function formatArchiveDate(value: string, locale = "ko"): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? value
    : date.toLocaleDateString(DATE_LOCALES[locale] ?? "ko-KR", { timeZone: "Asia/Seoul" });
}

export function archiveTitle({ title, originalUrl }: Pick<Archive, "originalUrl"> & { title?: string | null }): string {
  return title ?? originalUrl;
}

export function FolderView({ children }: { children: React.ReactNode }) {
  return <div className="page">{children}</div>;
}

export async function FolderDataView({ folder, archives }: { folder: Folder; archives: Archive[] }) {
  const [t, locale] = await Promise.all([getTranslations("folder"), getLocale()]);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="section-label">{t("sectionLabel")}</p>
          <h1>{folder.name}</h1>
        </div>
        <a className="btn btn-primary" href={`/app?folderId=${encodeURIComponent(folder.id)}`}>{t("saveNewPage")}</a>
      </div>
      <section aria-labelledby="folder-archives-heading">
        <div className="section-heading">
          <h2 id="folder-archives-heading">{t("archivesHeading")}</h2>
          <span className="muted nums">{t("count", { count: archives.length })}</span>
        </div>
        {archives.length ? (
          <ul aria-labelledby="folder-archives-heading" className="folder-archive-cards">
            {archives.map((archive) => {
              const title = archiveTitle({ title: archive.snapshot?.title, originalUrl: archive.originalUrl });
              return (
                <li className="folder-archive-card" key={archive.id}>
                  <div className="folder-archive-card__header">
                    <strong className="folder-archive-card__title">{title}</strong>
                    <a className="btn btn-ghost btn-sm" href={`/archives/${archive.id}`}>{t("open")}</a>
                  </div>
                  <p className="folder-archive-card__url mono" title={archive.originalUrl}>{archive.originalUrl}</p>
                  <dl className="folder-archive-card__meta">
                    <div>
                      <dt>{t("savedAt")}</dt>
                      <dd className="mono nums">{formatArchiveDate(archive.createdAt, locale)}</dd>
                    </div>
                  </dl>
                  <form action={setArchiveVisibilityAction} className="folder-archive-card__visibility">
                    <input name="id" type="hidden" value={archive.id} />
                    <label>
                      <span>{t("visibilityLabel")}</span>
                      <select aria-label={t("visibilityAria", { title })} className="input" name="visibility" defaultValue={archive.visibility}>
                        <option value="private">{t("visibilityPrivate")}</option>
                        <option value="public">{t("visibilityPublic")}</option>
                      </select>
                    </label>
                    <button className="btn btn-sm" type="submit">{t("save")}</button>
                  </form>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="card card-body">
            <p className="muted">{t("empty")}</p>
          </div>
        )}
      </section>
    </>
  );
}
