import { Suspense } from "react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import type { PublicArchiveItem } from "@/lib/archive/types";
import { BoxIcon, SearchIcon } from "@/app/icons";
import { archiveListHref, listCachedPublicArchives, parseArchiveSearchParams } from "./query";
import { ArchivesSkeleton } from "@/app/skeletons";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const DATE_LOCALES: Record<string, string> = {
  en: "en-US",
  ko: "ko-KR",
  ja: "ja-JP",
  zh: "zh-CN",
};

function formatDate(value: string, locale: string): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? value
    : date.toLocaleString(DATE_LOCALES[locale] ?? "en-US", { timeZone: "Asia/Seoul" });
}

function ArchiveCard({ item, locale, savedBadge }: { item: PublicArchiveItem; locale: string; savedBadge: string }) {
  return (
    <article className="card card-body public-archive-card">
      <div className="public-archive-card__body">
        <span className="public-archive-card__icon empty-mark"><BoxIcon size={13} /></span>
        <div className="public-archive-card__content">
          <span className="badge badge-accent">{savedBadge}</span>
          <h2 className="public-archive-card__title mt-2 text-lg">
            <Link href={`/archives/${item.id}`}>{item.title ?? item.originalUrl}</Link>
          </h2>
          <Link className="public-archive-card__url mono break-all" href={`/archives/${item.id}`}>{item.originalUrl}</Link>
          <div className="public-archive-card__tags chips mt-3">
            {item.tags.map((tag) => (
              <Link className="badge" href={archiveListHref({ tag: tag.slug })} key={tag.slug}>#{tag.name}</Link>
            ))}
          </div>
          <time className="public-archive-card__date mono dim nums mt-3 block" dateTime={item.capturedAt}>
            {formatDate(item.capturedAt, locale)}
          </time>
        </div>
      </div>
    </article>
  );
}

async function ArchivesContent({ searchParams }: { searchParams: SearchParams }) {
  const [raw, t, locale] = await Promise.all([searchParams, getTranslations("archives"), getLocale()]);
  const query = parseArchiveSearchParams(raw);
  const result = await listCachedPublicArchives(query);
  const visibleTags = Array.from(new Map(result.items.flatMap((item) => item.tags).map((tag) => [tag.slug, tag])).values());

  return (
    <div className="page public-archives-page">
      <div className="page-head">
        <div>
          <h1>{t("title")}</h1>
          <p>
            <span className="nums">{t("totalLabel", { count: result.total })}</span>
            {query.tag ? ` · #${query.tag}` : ""}
          </p>
        </div>
        <Link className="btn btn-primary" href="/app">{t("saveNewUrl")}</Link>
      </div>
      {raw.deleted === "1" ? <p className="notice" role="status">{t("deletedNotice")}</p> : null}
      <form action="/archives" className="toolbar public-archives-toolbar" method="get">
        <span className="search">
          <SearchIcon />
          <label className="sr-only" htmlFor="archive-search">{t("searchLabel")}</label>
          <input
            className="input"
            defaultValue={query.q}
            id="archive-search"
            key={query.q}
            maxLength={200}
            name="q"
            placeholder={t("searchPlaceholder")}
            type="search"
          />
        </span>
        {query.tag ? <input name="tag" type="hidden" value={query.tag} /> : null}
        <button className="btn" type="submit">{t("searchButton")}</button>
        {query.q || query.tag ? <Link className="btn btn-ghost" href="/archives">{t("resetFilters")}</Link> : null}
      </form>
      {visibleTags.length ? (
        <nav aria-label={t("tagsNavLabel")} className="chips public-archives-tags">
          <span className="section-label">{t("tagsHeading")}</span>
          {visibleTags.map((tag) => (
            <Link
              aria-current={query.tag === tag.slug ? "page" : undefined}
              className={`chip${query.tag === tag.slug ? " chip-active" : ""}`}
              href={archiveListHref({ q: query.q, tag: tag.slug })}
              key={tag.slug}
            >
              #{tag.name}
            </Link>
          ))}
        </nav>
      ) : null}
      <div aria-live="polite" className="card public-archives-results">
        <div className="public-archives-grid">
          {result.items.map((item) => (
            <ArchiveCard item={item} key={item.id} locale={locale} savedBadge={t("savedBadge")} />
          ))}
        </div>
        {!result.items.length ? (
          <div className="empty public-archives-empty">
            <span className="empty-mark"><SearchIcon size={17} /></span>
            <strong>{t("emptyTitle")}</strong>
            <p>{t("emptyDescription")}</p>
          </div>
        ) : null}
      </div>
      {result.pageCount > 1 ? (
        <nav aria-label={t("paginationLabel")} className="toolbar public-archives-pagination">
          {result.page > 1 ? <Link className="btn btn-sm" href={archiveListHref({ ...query, page: result.page - 1 })}>{t("prev")}</Link> : null}
          <span aria-current="page" className="badge nums">{result.page} / {result.pageCount}</span>
          {result.page < result.pageCount ? <Link className="btn btn-sm" href={archiveListHref({ ...query, page: result.page + 1 })}>{t("next")}</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}

export default function ArchivesPage({ searchParams }: { searchParams: SearchParams }) {
  return <Suspense fallback={<ArchivesSkeleton />}><ArchivesContent searchParams={searchParams} /></Suspense>;
}
