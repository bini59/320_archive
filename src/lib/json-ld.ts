import { getMessagesForLocale } from "@/i18n/request";
import type { Locale } from "@/i18n/config";
import { BILLING_PRICING, getLandingBillingParams } from "@/lib/billing/presentation";

function interpolateMessage(
  template: string,
  params: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match,
  );
}

export const LANDING_FAQ_KEYS = [
  { questionKey: "faq1Question", answerKey: "faq1Answer" },
  { questionKey: "faq2Question", answerKey: "faq2Answer" },
  { questionKey: "faq3Question", answerKey: "faq3Answer" },
  { questionKey: "faq4Question", answerKey: "faq4Answer" },
  { questionKey: "faq5Question", answerKey: "faq5Answer" },
] as const;

export interface JsonLdOffer {
  "@type": "Offer";
  name: string;
  description: string;
  price: string;
  priceCurrency: "USD";
  url: string;
  priceSpecification?: {
    "@type": "UnitPriceSpecification";
    price: string;
    priceCurrency: "USD";
    unitCode: "MON" | "ANN";
  };
}

export interface JsonLdWebSite {
  "@type": "WebSite";
  "@id": string;
  name: string;
  url: string;
  inLanguage: Locale;
  description: string;
}

export interface JsonLdSoftwareApplication {
  "@type": "SoftwareApplication";
  "@id": string;
  name: string;
  applicationCategory: "ProductivityApplication";
  operatingSystem: "Web";
  url: string;
  inLanguage: Locale;
  description: string;
  offers: JsonLdOffer[];
}

export interface JsonLdFAQPage {
  "@type": "FAQPage";
  "@id": string;
  url: string;
  inLanguage: Locale;
  mainEntity: {
    "@type": "Question";
    name: string;
    acceptedAnswer: {
      "@type": "Answer";
      text: string;
    };
  }[];
}

export interface LandingJsonLd {
  "@context": "https://schema.org";
  "@graph": [JsonLdWebSite, JsonLdSoftwareApplication, JsonLdFAQPage];
}

export function getSiteOrigin(rawOrigin?: string): string {
  const origin = (rawOrigin ?? process.env.APP_ORIGIN ?? "https://archive.bini59.dev").trim();
  return origin.replace(/\/+$/, "") || "https://archive.bini59.dev";
}

export function buildLandingJsonLd(
  locale: Locale,
  options?: { baseUrl?: string; localizedRoute?: boolean },
): LandingJsonLd {
  const messages = getMessagesForLocale(locale);
  const billingParams = getLandingBillingParams();
  const origin = getSiteOrigin(options?.baseUrl);
  const url = options?.localizedRoute ? `${origin}/${locale}` : `${origin}/`;
  const pricingUrl = `${url}#pricing`;
  const monthlyPrice = String(BILLING_PRICING.proMonthlyUsd);
  const yearlyPrice = String(BILLING_PRICING.proYearlyUsd);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${url}#website`,
        name: messages.metadata.title,
        url,
        inLanguage: locale,
        description: messages.metadata.description,
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${url}#software`,
        name: messages.metadata.title,
        applicationCategory: "ProductivityApplication",
        operatingSystem: "Web",
        url,
        inLanguage: locale,
        description: messages.metadata.description,
        offers: [
          {
            "@type": "Offer",
            name: messages.site.freePlanName,
            description: messages.site.freePlanDescription,
            price: "0",
            priceCurrency: "USD",
            url: pricingUrl,
          },
          {
            "@type": "Offer",
            name: `${messages.site.proPlanName} (${messages.site.billingMonthly})`,
            description: messages.site.proPlanDescription,
            price: monthlyPrice,
            priceCurrency: "USD",
            url: pricingUrl,
            priceSpecification: {
              "@type": "UnitPriceSpecification",
              price: monthlyPrice,
              priceCurrency: "USD",
              unitCode: "MON",
            },
          },
          {
            "@type": "Offer",
            name: `${messages.site.proPlanName} (${messages.site.billingAnnual})`,
            description: messages.site.proPlanDescription,
            price: yearlyPrice,
            priceCurrency: "USD",
            url: pricingUrl,
            priceSpecification: {
              "@type": "UnitPriceSpecification",
              price: yearlyPrice,
              priceCurrency: "USD",
              unitCode: "ANN",
            },
          },
        ],
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        url,
        inLanguage: locale,
        mainEntity: LANDING_FAQ_KEYS.map(({ questionKey, answerKey }) => ({
          "@type": "Question",
          name: interpolateMessage(messages.site[questionKey], billingParams),
          acceptedAnswer: {
            "@type": "Answer",
            text: interpolateMessage(messages.site[answerKey], billingParams),
          },
        })),
      },
    ],
  };
}

export function serializeJsonLd(data: unknown): string {
  return (JSON.stringify(data) ?? "null")
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
