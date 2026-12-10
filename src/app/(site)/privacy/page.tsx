import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { LegalPage } from "@/components/legal-page";
import { defaultLocale, isLocale } from "@/i18n/config";
import { buildLegalMetadata } from "@/lib/site-metadata";

export async function generateMetadata(): Promise<Metadata> {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  return buildLegalMetadata("privacy", locale, false);
}

export default function PrivacyPage() {
  return <LegalPage docKey="privacy" localizedRoute={false} />;
}
