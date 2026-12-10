import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SiteLanding } from "@/components/site-landing";
import { buildLanguageAlternates } from "@/i18n/config";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata");
  return {
    title: { absolute: t("title") },
    description: t("description"),
    alternates: {
      canonical: "/",
      languages: buildLanguageAlternates(),
    },
  };
}

export default function SiteHomePage() {
  return <SiteLanding />;
}
