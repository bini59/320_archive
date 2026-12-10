"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { Archive, ArchiveVisibility, Folder } from "@/lib/archive/types";
import { ApiError, useFolderArchivesQuery, useSetArchiveVisibilityMutation } from "@/lib/query";
import { useUiStore, type ListSortOrder, type ListVisibilityFilter } from "@/stores";
import { archiveTitle, formatArchiveDate } from "./folder-view-utils";

function ArchiveVisibilityRow({
  archive,
  title,
  folderId,
}: {
  archive: Archive;
  title: string;
  folderId: string;
}) {
  const t = useTranslations("folder");
  const mutation = useSetArchiveVisibilityMutation(folderId);
  const [draft, setDraft] = useState<ArchiveVisibility>(archive.visibility);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(archive.visibility);
  }, [archive.visibility]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      await mutation.mutateAsync({ id: archive.id, visibility: draft });
    } catch (caught) {
      setDraft(archive.visibility);
      if (caught instanceof ApiError) {
        setError(caught.message);
      } else {
        setError(t("visibilityUpdateError"));
      }
    }
  }

  return (
    <form className="folder-archive-card__visibility" onSubmit={handleSubmit}>
      <input name="id" type="hidden" value={archive.id} />
      <label>
        <span>{t("visibilityLabel")}</span>
        <select
          aria-label={t("visibilityAria", { title })}
          className="input"
          disabled={mutation.isPending}
          name="visibility"
          onChange={(event) => setDraft(event.target.value === "public" ? "public" : "private")}
          value={draft}
        >
          <option value="private">{t("visibilityPrivate")}</option>
          <option value="public">{t("visibilityPublic")}</option>
        </select>
      </label>
      <button className="btn btn-sm" disabled={mutation.isPending} type="submit">
        {t("save")}
      </button>
      {error ? (
        <p aria-live="polite" className="error text-xs" role="status">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export function FolderArchivesClient({
  initialFolder,
  initialArchives,
  locale,
}: {
  initialFolder: Folder;
  initialArchives: Archive[];
  locale: string;
}) {
  const t = useTranslations("folder");
  const initialData = useMemo(
    () => ({ folder: initialFolder, archives: initialArchives }),
    [initialFolder, initialArchives],
  );
  const { data } = useFolderArchivesQuery(initialFolder.id, initialData);

  const folder = data?.folder ?? initialFolder;
  const archives = data?.archives ?? initialArchives;
  const listSort = useUiStore((state) => state.listSort);
  const listVisibilityFilter = useUiStore((state) => state.listVisibilityFilter);
  const setListSort = useUiStore((state) => state.setListSort);
  const setListVisibilityFilter = useUiStore((state) => state.setListVisibilityFilter);
  const resetListFilters = useUiStore((state) => state.resetListFilters);
  const hasActiveFilters = listSort !== "newest" || listVisibilityFilter !== "all";

  const visibleArchives = useMemo(() => {
    const filtered =
      listVisibilityFilter === "all"
        ? archives
        : archives.filter((item) => item.visibility === listVisibilityFilter);

    return [...filtered].sort((a, b) => {
      if (listSort === "oldest") {
        return a.createdAt.localeCompare(b.createdAt);
      }
      if (listSort === "title") {
        const titleA = archiveTitle({ title: a.snapshot?.title, originalUrl: a.originalUrl });
        const titleB = archiveTitle({ title: b.snapshot?.title, originalUrl: b.originalUrl });
        return titleA.localeCompare(titleB);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [archives, listSort, listVisibilityFilter]);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="section-label">{t("sectionLabel")}</p>
          <h1>{folder.name}</h1>
        </div>
        <a className="btn btn-primary" href={`/app?folderId=${encodeURIComponent(folder.id)}`}>
          {t("saveNewPage")}
        </a>
      </div>
      <section aria-labelledby="folder-archives-heading">
        <div className="section-heading">
          <h2 id="folder-archives-heading">{t("archivesHeading")}</h2>
          <span className="muted nums">{t("count", { count: visibleArchives.length })}</span>
        </div>
        {archives.length > 0 ? (
          <div className="toolbar mb-3 flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs">
              <span className="muted">{t("filterLabel")}</span>
              <select
                aria-label={t("filterLabel")}
                className="input"
                onChange={(event) => setListVisibilityFilter(event.target.value as ListVisibilityFilter)}
                value={listVisibilityFilter}
              >
                <option value="all">{t("filterAll")}</option>
                <option value="private">{t("visibilityPrivate")}</option>
                <option value="public">{t("visibilityPublic")}</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-xs">
              <span className="muted">{t("sortLabel")}</span>
              <select
                aria-label={t("sortLabel")}
                className="input"
                onChange={(event) => setListSort(event.target.value as ListSortOrder)}
                value={listSort}
              >
                <option value="newest">{t("sortNewest")}</option>
                <option value="oldest">{t("sortOldest")}</option>
                <option value="title">{t("sortTitle")}</option>
              </select>
            </label>
            {hasActiveFilters ? (
              <button className="btn btn-ghost btn-sm" onClick={resetListFilters} type="button">
                {t("resetFilters")}
              </button>
            ) : null}
          </div>
        ) : null}
        {visibleArchives.length ? (
          <ul aria-labelledby="folder-archives-heading" className="folder-archive-cards">
            {visibleArchives.map((archive) => {
              const title = archiveTitle({ title: archive.snapshot?.title, originalUrl: archive.originalUrl });
              return (
                <li className="folder-archive-card" key={archive.id}>
                  <div className="folder-archive-card__header">
                    <strong className="folder-archive-card__title">{title}</strong>
                    <a className="btn btn-ghost btn-sm" href={`/archives/${archive.id}`}>
                      {t("open")}
                    </a>
                  </div>
                  <p className="folder-archive-card__url mono" title={archive.originalUrl}>
                    {archive.originalUrl}
                  </p>
                  <dl className="folder-archive-card__meta">
                    <div>
                      <dt>{t("savedAt")}</dt>
                      <dd className="mono nums">{formatArchiveDate(archive.createdAt, locale)}</dd>
                    </div>
                  </dl>
                  <ArchiveVisibilityRow archive={archive} folderId={folder.id} title={title} />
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
