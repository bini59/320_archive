import { describe, expect, it } from "vitest";
import { locales } from "@/i18n/config";
import { BILLING_PRICING } from "@/lib/billing/presentation";
import { buildLandingJsonLd, LANDING_FAQ_KEYS, serializeJsonLd } from "./json-ld";
import { LEGAL_DOC_KEYS, LEGAL_DOCUMENTS } from "./legal-content";

describe("landing JSON-LD", () => {
  it("builds WebSite, SoftwareApplication, and FAQPage graph for all 4 locales", () => {
    for (const locale of locales) {
      const jsonLd = buildLandingJsonLd(locale, {
        baseUrl: "https://archive.example.test",
        localizedRoute: true,
      });

      expect(jsonLd["@context"]).toBe("https://schema.org");
      expect(jsonLd["@graph"]).toHaveLength(3);

      const [website, software, faq] = jsonLd["@graph"];
      expect(website["@type"]).toBe("WebSite");
      expect(website.inLanguage).toBe(locale);
      expect(website.url).toBe(`https://archive.example.test/${locale}`);

      expect(software["@type"]).toBe("SoftwareApplication");
      expect(software.offers).toHaveLength(3);
      expect(software.offers.map((offer) => offer.price)).toEqual([
        "0",
        String(BILLING_PRICING.proMonthlyUsd),
        String(BILLING_PRICING.proYearlyUsd),
      ]);

      expect(faq["@type"]).toBe("FAQPage");
      expect(faq.mainEntity).toHaveLength(LANDING_FAQ_KEYS.length);
      for (const item of faq.mainEntity) {
        expect(item.name.length).toBeGreaterThan(0);
        expect(item.acceptedAnswer.text.length).toBeGreaterThan(0);
        expect(item.name).not.toMatch(/\{\w+\}/);
        expect(item.acceptedAnswer.text).not.toMatch(/\{\w+\}/);
      }
    }
  });

  it("uses root URL when localizedRoute is false", () => {
    const jsonLd = buildLandingJsonLd("en", {
      baseUrl: "https://archive.example.test/",
      localizedRoute: false,
    });
    expect(jsonLd["@graph"][0].url).toBe("https://archive.example.test/");
  });

  it("escapes script-breaking characters in serializeJsonLd", () => {
    const serialized = serializeJsonLd({ html: "</script>&<tag>\u2028\u2029" });
    expect(serialized).not.toContain("</script>");
    expect(serialized).toContain("\\u003c/script\\u003e\\u0026\\u003ctag\\u003e\\u2028\\u2029");
  });
});

describe("legal content", () => {
  it("provides non-empty localized documents for terms, privacy, and refund across all 4 locales", () => {
    for (const docKey of LEGAL_DOC_KEYS) {
      for (const locale of locales) {
        const doc = LEGAL_DOCUMENTS[docKey][locale];
        expect(doc.title.length).toBeGreaterThan(0);
        expect(doc.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(doc.intro.length).toBeGreaterThan(0);
        expect(doc.sections.length).toBeGreaterThanOrEqual(4);
        for (const section of doc.sections) {
          expect(section.heading.length).toBeGreaterThan(0);
          expect(section.paragraphs.length).toBeGreaterThan(0);
        }
      }
    }
  });
});
