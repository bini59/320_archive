import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteLanding } from "@/components/site-landing";
import { isLocale } from "@/i18n/config";
import { buildLandingMetadata } from "@/lib/site-metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return buildLandingMetadata(locale, true);
}

export default async function LocalizedSiteHomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return <SiteLanding localizedRoute />;
}
