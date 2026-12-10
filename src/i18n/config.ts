export const locales = ["en", "ko", "ja", "zh"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

export const LOCALE_COOKIE = "NEXT_LOCALE";
export const LOCALE_HEADER = "x-inamber-locale";

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  ko: "한국어",
  ja: "日本語",
  zh: "中文",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

export function extractRouteLocale(pathname: string): Locale | null {
  const match = /^\/([^/]+)(?:\/|$)/.exec(pathname);
  if (!match) return null;
  return isLocale(match[1]) ? match[1] : null;
}

export function replaceRouteLocale(pathname: string, nextLocale: Locale): string {
  const current = extractRouteLocale(pathname);
  if (!current) return pathname;
  const rest = pathname.slice(current.length + 1);
  return `/${nextLocale}${rest}`;
}

export function parseAcceptLanguage(header: string | null | undefined): Locale | null {
  if (!header) return null;

  const candidates = header
    .split(",")
    .map((part, index) => {
      const [rawTag, ...params] = part.trim().split(";");
      const tag = rawTag?.trim().toLowerCase();
      if (!tag) return null;

      let quality = 1;
      for (const param of params) {
        const [key, value] = param.trim().split("=");
        if (key?.toLowerCase() === "q" && value !== undefined) {
          const parsed = Number.parseFloat(value);
          if (Number.isNaN(parsed)) return null;
          quality = parsed;
        }
      }

      if (quality <= 0) return null;
      return { tag, quality, index };
    })
    .filter((entry): entry is { tag: string; quality: number; index: number } => entry !== null)
    .sort((a, b) => b.quality - a.quality || a.index - b.index);

  for (const { tag } of candidates) {
    if (isLocale(tag)) return tag;
    const primary = tag.split("-")[0];
    if (isLocale(primary)) return primary;
  }

  return null;
}

export function resolveLocale(sources: {
  routeLocale?: string | null;
  cookieLocale?: string | null;
  acceptLanguage?: string | null;
}): Locale {
  if (isLocale(sources.routeLocale)) return sources.routeLocale;
  if (isLocale(sources.cookieLocale)) return sources.cookieLocale;
  return parseAcceptLanguage(sources.acceptLanguage) ?? defaultLocale;
}

export function buildLanguageAlternates(path = ""): Record<string, string> {
  const normalized = path === "/" || path === "" ? "" : path.startsWith("/") ? path : `/${path}`;
  const alternates: Record<string, string> = {
    "x-default": normalized || "/",
  };
  for (const locale of locales) {
    alternates[locale] = `/${locale}${normalized}`;
  }
  return alternates;
}

export function isProtectedAppPath(pathname: string): boolean {
  return pathname === "/app" || pathname.startsWith("/app/");
}
