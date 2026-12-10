import type { Archive } from "@/lib/archive/types";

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
