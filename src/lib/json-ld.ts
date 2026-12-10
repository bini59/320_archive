import { getMessagesForLocale } from "@/i18n/request";
import type { Locale } from "@/i18n/config";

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
  const origin = getSiteOrigin(options?.baseUrl);
  const url = options?.localizedRoute ? `${origin}/${locale}` : `${origin}/`;
  const pricingUrl = `${url}#pricing`;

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
            price: "5",
            priceCurrency: "USD",
            url: pricingUrl,
            priceSpecification: {
              "@type": "UnitPriceSpecification",
              price: "5",
              priceCurrency: "USD",
              unitCode: "MON",
            },
          },
          {
            "@type": "Offer",
            name: `${messages.site.proPlanName} (${messages.site.billingAnnual})`,
            description: messages.site.proPlanDescription,
            price: "39",
            priceCurrency: "USD",
            url: pricingUrl,
            priceSpecification: {
              "@type": "UnitPriceSpecification",
              price: "39",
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
          name: messages.site[questionKey],
          acceptedAnswer: {
            "@type": "Answer",
            text: messages.site[answerKey],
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
