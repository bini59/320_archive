import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { SiteLanding } from "@/components/site-landing";
import { defaultLocale, isLocale } from "@/i18n/config";
import { buildLandingMetadata } from "@/lib/site-metadata";

export async function generateMetadata(): Promise<Metadata> {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  return buildLandingMetadata(locale, false);
}

export default function SiteHomePage() {
  return <SiteLanding localizedRoute={false} />;
}
