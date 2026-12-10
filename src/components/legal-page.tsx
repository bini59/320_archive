import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@/app/icons";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { LEGAL_DOCUMENTS, type LegalDocKey } from "@/lib/legal-content";

const LEGAL_NAV: {
  key: LegalDocKey;
  href: string;
  labelKey: "terms" | "privacy" | "refund";
}[] = [
  { key: "terms", href: "/terms", labelKey: "terms" },
  { key: "privacy", href: "/privacy", labelKey: "privacy" },
  { key: "refund", href: "/refund", labelKey: "refund" },
];

export async function LegalPage({
  docKey,
  localizedRoute = false,
}: {
  docKey: LegalDocKey;
  localizedRoute?: boolean;
}) {
  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const tCommon = await getTranslations("common");
  const tFooter = await getTranslations("footer");
  const tNav = await getTranslations("nav");
  const tLegal = await getTranslations("legal");

  const doc = LEGAL_DOCUMENTS[docKey][locale];
  const prefix = localizedRoute ? `/${locale}` : "";
  const homeHref = localizedRoute ? `/${locale}` : "/";

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8 sm:py-16">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <nav aria-label={tNav("legalNav")} className="flex flex-wrap gap-2">
          {LEGAL_NAV.map((item) => {
            const active = item.key === docKey;
            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium no-underline transition-colors hover:no-underline ${
                  active
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-line text-fg-2 hover:border-line-strong hover:text-fg"
                }`}
                href={`${prefix}${item.href}`}
                key={item.key}
              >
                {tFooter(item.labelKey)}
              </Link>
            );
          })}
        </nav>

        <Link
          className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-2 no-underline transition-colors hover:text-fg hover:no-underline"
          href={homeHref}
        >
          <ArrowLeftIcon size={14} />
          <span>{tCommon("backToHome")}</span>
        </Link>
      </div>

      <article>
        <header className="border-b border-line pb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-4xl">
            {doc.title}
          </h1>
          <p className="mt-2 text-xs text-fg-3 sm:text-sm">
            {tLegal("lastUpdated")}: {doc.updatedAt}
          </p>
          <p className="mt-4 text-sm leading-7 text-fg-2 sm:text-base">{doc.intro}</p>
        </header>

        <div className="mt-8 space-y-8">
          {doc.sections.map((section) => (
            <section className="space-y-3" key={section.heading}>
              <h2 className="text-lg font-semibold tracking-tight text-fg sm:text-xl">
                {section.heading}
              </h2>
              {section.paragraphs.map((paragraph) => (
                <p className="text-sm leading-7 text-fg-2 sm:text-base" key={paragraph}>
                  {paragraph}
                </p>
              ))}
              {section.bullets && (
                <ul className="list-disc space-y-2 pl-5 text-sm leading-7 text-fg-2 sm:text-base">
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </article>
    </div>
  );
}
