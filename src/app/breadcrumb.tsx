"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

type BreadcrumbFolder = {
  id: string;
  name: string;
};

export function Breadcrumb({ folders = [] }: { folders?: BreadcrumbFolder[] }) {
  const pathname = usePathname();
  const tCommon = useTranslations("common");
  const t = useTranslations("breadcrumb");

  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const archiveDetail = normalized.startsWith("/archives/");
  const folderMatch = /^\/library\/([^/]+)/.exec(normalized);
  const folderId = folderMatch?.[1] ?? null;
  const activeFolder = folderId ? folders.find((folder) => folder.id === folderId) : null;

  function currentLabel(): string {
    if (normalized === "/app" || normalized.startsWith("/app/") || normalized === "/") return t("register");
    if (normalized === "/settings" || normalized.startsWith("/settings/")) return t("settings");
    if (normalized === "/admin" || normalized.startsWith("/admin/")) return t("admin");
    if (normalized === "/archives") return t("archives");
    if (archiveDetail) return t("snapshot");
    if (normalized === "/library") return t("library");
    if (activeFolder) return activeFolder.name;
    if (folderId) return t("library");
    return t("archive");
  }

  return (
    <nav aria-label={t("ariaLabel")} className="crumb mono">
      <Link href="/app">{tCommon("brand")}</Link>
      {archiveDetail ? (
        <>
          <span aria-hidden="true">/</span>
          <Link href="/archives">{t("archives")}</Link>
        </>
      ) : null}
      {activeFolder ? (
        <>
          <span aria-hidden="true">/</span>
          <Link href="/library">{t("library")}</Link>
        </>
      ) : null}
      <span aria-hidden="true">/</span>
      <strong aria-current="page">{currentLabel()}</strong>
    </nav>
  );
}
