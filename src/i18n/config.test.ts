import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import ko from "../../messages/ko.json";
import ja from "../../messages/ja.json";
import zh from "../../messages/zh.json";
import {
  buildLanguageAlternates,
  defaultLocale,
  extractRouteLocale,
  isLocale,
  isProtectedAppPath,
  locales,
  parseAcceptLanguage,
  replaceRouteLocale,
  resolveLocale,
} from "./config";

function collectKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj)
    .flatMap(([key, value]) => {
      const fullKey = prefix ? `${prefix}.${key}` : key;
      if (value && typeof value === "object" && !Array.isArray(value)) {
        return collectKeys(value as Record<string, unknown>, fullKey);
      }
      return [fullKey];
    })
    .sort();
}

describe("i18n config", () => {
  it("supports en, ko, ja, zh with en as default", () => {
    expect(locales).toEqual(["en", "ko", "ja", "zh"]);
    expect(defaultLocale).toBe("en");
    expect(isLocale("en")).toBe(true);
    expect(isLocale("ko")).toBe(true);
    expect(isLocale("ja")).toBe(true);
    expect(isLocale("zh")).toBe(true);
    expect(isLocale("fr")).toBe(false);
    expect(isLocale("EN")).toBe(false);
    expect(isLocale(null)).toBe(false);
  });

  it("extracts and replaces route locales on landing paths", () => {
    expect(extractRouteLocale("/en")).toBe("en");
    expect(extractRouteLocale("/ko")).toBe("ko");
    expect(extractRouteLocale("/ja/pricing")).toBe("ja");
    expect(extractRouteLocale("/zh/")).toBe("zh");
    expect(extractRouteLocale("/")).toBeNull();
    expect(extractRouteLocale("/app")).toBeNull();
    expect(extractRouteLocale("/archives/123")).toBeNull();
    expect(extractRouteLocale("/fr")).toBeNull();

    expect(replaceRouteLocale("/ko", "ja")).toBe("/ja");
    expect(replaceRouteLocale("/en/pricing", "zh")).toBe("/zh/pricing");
    expect(replaceRouteLocale("/app", "ko")).toBe("/app");
  });

  it("parses Accept-Language headers respecting quality weights", () => {
    expect(parseAcceptLanguage("ko-KR,ko;q=0.9,en-US;q=0.8")).toBe("ko");
    expect(parseAcceptLanguage("fr-FR,fr;q=0.9,ja;q=0.7,en;q=0.5")).toBe("ja");
    expect(parseAcceptLanguage("zh-CN,zh;q=0.9")).toBe("zh");
    expect(parseAcceptLanguage("zh-TW;q=0.8,ko;q=0.9")).toBe("ko");
    expect(parseAcceptLanguage("en;q=0,ko;q=0.5")).toBe("ko");
    expect(parseAcceptLanguage("fr,de")).toBeNull();
    expect(parseAcceptLanguage("")).toBeNull();
    expect(parseAcceptLanguage(null)).toBeNull();
  });

  it("resolves locale with precedence route > cookie > accept-language > default", () => {
    expect(resolveLocale({ routeLocale: "ja", cookieLocale: "ko", acceptLanguage: "zh-CN" })).toBe("ja");
    expect(resolveLocale({ routeLocale: null, cookieLocale: "ko", acceptLanguage: "ja-JP" })).toBe("ko");
    expect(resolveLocale({ routeLocale: null, cookieLocale: "invalid", acceptLanguage: "zh-Hans" })).toBe("zh");
    expect(resolveLocale({ routeLocale: null, cookieLocale: null, acceptLanguage: "fr-FR" })).toBe("en");
    expect(resolveLocale({})).toBe("en");
  });

  it("builds hreflang alternates for root and subpaths", () => {
    expect(buildLanguageAlternates()).toEqual({
      "x-default": "/",
      en: "/en",
      ko: "/ko",
      ja: "/ja",
      zh: "/zh",
    });
    expect(buildLanguageAlternates("/pricing")).toEqual({
      "x-default": "/pricing",
      en: "/en/pricing",
      ko: "/ko/pricing",
      ja: "/ja/pricing",
      zh: "/zh/pricing",
    });
  });

  it("matches only /app and its descendants as protected app paths", () => {
    expect(isProtectedAppPath("/app")).toBe(true);
    expect(isProtectedAppPath("/app/")).toBe(true);
    expect(isProtectedAppPath("/app/register")).toBe(true);
    expect(isProtectedAppPath("/")).toBe(false);
    expect(isProtectedAppPath("/en")).toBe(false);
    expect(isProtectedAppPath("/archives")).toBe(false);
    expect(isProtectedAppPath("/archives/123")).toBe(false);
    expect(isProtectedAppPath("/apple")).toBe(false);
  });

  it("keeps identical translation keys across all 4 locale catalogs", () => {
    const enKeys = collectKeys(en);
    expect(collectKeys(ko)).toEqual(enKeys);
    expect(collectKeys(ja)).toEqual(enKeys);
    expect(collectKeys(zh)).toEqual(enKeys);
  });
});
