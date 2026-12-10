import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { buildLanguageAlternates, type Locale } from "@/i18n/config";
import type { LegalDocKey } from "@/lib/legal-content";

const OG_LOCALES: Record<Locale, string> = {
  en: "en_US",
  ko: "ko_KR",
  ja: "ja_JP",
  zh: "zh_CN",
};

const LEGAL_METADATA_KEYS: Record<
  LegalDocKey,
  { titleKey: "termsTitle" | "privacyTitle" | "refundTitle"; descKey: "termsDescription" | "privacyDescription" | "refundDescription" }
> = {
  terms: { titleKey: "termsTitle", descKey: "termsDescription" },
  privacy: { titleKey: "privacyTitle", descKey: "privacyDescription" },
  refund: { titleKey: "refundTitle", descKey: "refundDescription" },
};

export async function buildLandingMetadata(
  locale: Locale,
  localizedRoute: boolean,
): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "metadata" });
  const canonical = localizedRoute ? `/${locale}` : "/";

  return {
    title: { absolute: t("title") },
    description: t("description"),
    alternates: {
      canonical,
      languages: buildLanguageAlternates(),
    },
    openGraph: {
      type: "website",
      siteName: t("title"),
      title: t("ogTitle"),
      description: t("ogDescription"),
      url: canonical,
      locale: OG_LOCALES[locale],
      images: [
        {
          url: "https://static.bini59.dev/logo/logo-128.png",
          width: 128,
          height: 128,
          alt: t("title"),
        },
      ],
    },
    twitter: {
      card: "summary",
      title: t("ogTitle"),
      description: t("ogDescription"),
    },
  };
}

export async function buildLegalMetadata(
  docKey: LegalDocKey,
  locale: Locale,
  localizedRoute: boolean,
): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "metadata" });
  const { titleKey, descKey } = LEGAL_METADATA_KEYS[docKey];
  const path = `/${docKey}`;
  const canonical = localizedRoute ? `/${locale}${path}` : path;

  return {
    title: t(titleKey),
    description: t(descKey),
    alternates: {
      canonical,
      languages: buildLanguageAlternates(path),
    },
    openGraph: {
      type: "article",
      siteName: t("title"),
      title: `${t(titleKey)} · ${t("title")}`,
      description: t(descKey),
      url: canonical,
      locale: OG_LOCALES[locale],
    },
  };
}
