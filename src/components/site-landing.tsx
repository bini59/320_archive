import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import {
  ArchiveBoxIcon,
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  FileTextIcon,
  FolderIcon,
  LinkIcon,
  LockIcon,
  ShieldCheckIcon,
} from "@/app/icons";
import { PricingSection } from "@/components/pricing-section";
import { isLocale, defaultLocale, type Locale } from "@/i18n/config";
import { getLandingBillingParams } from "@/lib/billing/presentation";
import { buildLandingJsonLd, LANDING_FAQ_KEYS, serializeJsonLd } from "@/lib/json-ld";

function ProductPreview({
  labels,
}: {
  labels: {
    ariaLabel: string;
    windowTitle: string;
    articleTitle: string;
    articleMeta: string;
    status: string;
    folder: string;
    tabRendered: string;
    tabReader: string;
    tabOriginal: string;
    excerpt: string;
    url: string;
    savedBadge: string;
  };
}) {
  return (
    <figure aria-label={labels.ariaLabel} className="relative mx-auto w-full max-w-[560px]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 -z-10 rounded-[2.5rem] bg-accent-soft blur-3xl"
      />
      <div className="overflow-hidden rounded-2xl border border-line bg-panel shadow-panel">
        <div
          aria-hidden="true"
          className="flex items-center gap-1.5 border-b border-line px-4 py-3"
        >
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="ml-3 text-xs text-fg-3">{labels.windowTitle}</span>
        </div>

        <div className="p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-semibold text-fg">{labels.articleTitle}</p>
              <p className="mt-1 text-xs text-fg-2">{labels.articleMeta}</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ok/15 px-2.5 py-1 text-xs font-medium text-ok">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-ok" />
              {labels.status}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-bg px-2.5 py-1 text-xs text-fg-2">
              <FolderIcon size={13} />
              <span>{labels.folder}</span>
            </span>

            <div
              aria-hidden="true"
              className="inline-flex rounded-lg border border-line bg-panel-2 p-0.5 text-[11px]"
            >
              <span className="rounded-md px-2 py-1 text-fg-3">{labels.tabRendered}</span>
              <span className="rounded-md bg-raise px-2 py-1 font-medium text-fg shadow-xs">
                {labels.tabReader}
              </span>
              <span className="rounded-md px-2 py-1 text-fg-3">{labels.tabOriginal}</span>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-line bg-bg p-3.5">
            <p className="text-xs leading-6 text-fg-2 sm:text-[13px]">{labels.excerpt}</p>
          </div>

          <div className="mt-4 flex items-center gap-2 rounded-lg border border-line bg-bg p-2 pl-3">
            <p className="mono min-w-0 flex-1 truncate text-xs text-fg-3">{labels.url}</p>
            <span className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-accent px-2.5 text-xs font-medium text-accent-fg">
              <CheckIcon size={13} />
              {labels.savedBadge}
            </span>
          </div>
        </div>
      </div>
    </figure>
  );
}

export async function SiteLanding({
  localizedRoute = false,
}: {
  localizedRoute?: boolean;
}) {
  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("site");

  const jsonLd = buildLandingJsonLd(locale, { localizedRoute });

  const steps = [
    {
      icon: LinkIcon,
      number: "01",
      title: t("step1Title"),
      description: t("step1Description"),
    },
    {
      icon: ArchiveBoxIcon,
      number: "02",
      title: t("step2Title"),
      description: t("step2Description"),
    },
    {
      icon: FolderIcon,
      number: "03",
      title: t("step3Title"),
      description: t("step3Description"),
    },
  ];

  const useCases = [
    { title: t("useCase1Title"), description: t("useCase1Description") },
    { title: t("useCase2Title"), description: t("useCase2Description") },
    { title: t("useCase3Title"), description: t("useCase3Description") },
  ];

  const trustPoints = [
    {
      icon: ShieldCheckIcon,
      title: t("feature1Title"),
      description: t("feature1Description"),
    },
    {
      icon: FileTextIcon,
      title: t("feature2Title"),
      description: t("feature2Description"),
    },
    {
      icon: LockIcon,
      title: t("feature3Title"),
      description: t("feature3Description"),
    },
  ];

  const billingParams = getLandingBillingParams();
  const faqs = LANDING_FAQ_KEYS.map(({ questionKey, answerKey }) => ({
    question: t(questionKey, billingParams),
    answer: t(answerKey, billingParams),
  }));

  return (
    <div className="w-full">
      <script
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        type="application/ld+json"
      />

      {/* Hero */}
      <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
        <div className="flex flex-col items-start">
          <span className="inline-flex items-center rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent">
            {t("badge")}
          </span>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-balance text-fg sm:text-5xl sm:leading-[1.12]">
            {t("heroTitle")}
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-fg-2 sm:text-lg sm:leading-8">
            {t("heroDescription")}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-fg px-5 text-sm font-medium text-bg no-underline transition-opacity hover:opacity-88 hover:no-underline"
              href="/app"
            >
              <span>{t("primaryCta")}</span>
              <ArrowRightIcon size={15} />
            </Link>
            <Link
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line-strong bg-raise px-5 text-sm font-medium text-fg no-underline transition-colors hover:bg-panel-2 hover:no-underline"
              href="/archives"
            >
              {t("secondaryCta")}
            </Link>
          </div>
          <p className="mt-4 text-xs text-fg-3">{t("heroTrustNote")}</p>
        </div>

        <ProductPreview
          labels={{
            ariaLabel: t("previewAriaLabel"),
            windowTitle: t("previewWindowTitle"),
            articleTitle: t("previewArticleTitle"),
            articleMeta: t("previewArticleMeta"),
            status: t("previewStatus"),
            folder: t("previewFolder"),
            tabRendered: t("previewTabRendered"),
            tabReader: t("previewTabReader"),
            tabOriginal: t("previewTabOriginal"),
            excerpt: t("previewExcerpt"),
            url: t("previewUrl"),
            savedBadge: t("previewSavedBadge"),
          }}
        />
      </section>

      {/* 3-Step Flow */}
      <section
        aria-labelledby="steps-heading"
        className="scroll-mt-20 border-y border-line bg-panel/60"
        id="features"
      >
        <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
          <p className="text-sm font-semibold text-accent">{t("stepsEyebrow")}</p>
          <h2
            className="mt-3 text-2xl font-semibold tracking-tight text-fg sm:text-3xl"
            id="steps-heading"
          >
            {t("stepsTitle")}
          </h2>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {steps.map(({ icon: Icon, number, title, description }) => (
              <article className="rounded-2xl border border-line bg-bg p-6" key={number}>
                <div className="flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent">
                    <Icon size={19} />
                  </span>
                  <span aria-hidden="true" className="mono text-xs text-fg-3">
                    {number}
                  </span>
                </div>
                <h3 className="mt-6 text-base font-semibold text-fg">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-fg-2">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Use Cases & Trust / Preservation Points */}
      <section aria-labelledby="workflow-heading" className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <div className="grid gap-10 lg:grid-cols-[0.82fr_1.18fr] lg:items-start">
          <div>
            <p className="text-sm font-semibold text-accent">{t("workflowEyebrow")}</p>
            <h2
              className="mt-3 text-2xl font-semibold tracking-tight text-balance text-fg sm:text-3xl"
              id="workflow-heading"
            >
              {t("workflowTitle")}
            </h2>
            <p className="mt-4 text-sm leading-7 text-fg-2 sm:text-base">
              {t("workflowDescription")}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {useCases.map(({ title, description }) => (
              <article className="rounded-2xl border border-line bg-panel p-5" key={title}>
                <h3 className="text-sm font-semibold text-fg">{title}</h3>
                <p className="mt-2 text-xs leading-6 text-fg-2 sm:text-sm">{description}</p>
              </article>
            ))}
          </div>
        </div>

        <div className="mt-12 grid overflow-hidden rounded-2xl border border-line bg-panel md:grid-cols-3">
          {trustPoints.map(({ icon: Icon, title, description }, index) => (
            <div
              className={`p-6 ${index > 0 ? "border-t border-line md:border-t-0 md:border-l" : ""}`}
              key={title}
            >
              <span className="inline-flex text-accent">
                <Icon size={20} />
              </span>
              <h3 className="mt-4 text-sm font-semibold text-fg sm:text-base">{title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-fg-2">{description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <PricingSection />

      {/* FAQ */}
      <section
        aria-labelledby="faq-heading"
        className="scroll-mt-20 border-y border-line bg-panel/60"
        id="faq"
      >
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-20 sm:px-8 sm:py-24 lg:grid-cols-[0.72fr_1.28fr]">
          <div>
            <p className="text-sm font-semibold text-accent">{t("faqEyebrow")}</p>
            <h2
              className="mt-3 text-2xl font-semibold tracking-tight text-fg sm:text-3xl"
              id="faq-heading"
            >
              {t("faqTitle")}
            </h2>
          </div>

          <div className="divide-y divide-line rounded-2xl border border-line bg-bg px-5 sm:px-6">
            {faqs.map(({ question, answer }) => (
              <details className="group py-5" key={question}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-fg sm:text-base">
                  <span>{question}</span>
                  <span className="shrink-0 text-fg-3 transition-transform group-open:rotate-180">
                    <ChevronDownIcon size={16} />
                  </span>
                </summary>
                <p className="max-w-2xl pt-3 text-sm leading-6 text-fg-2">{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section
        aria-labelledby="bottom-cta-heading"
        className="mx-auto w-full max-w-6xl px-5 py-20 text-center sm:px-8 sm:py-24"
      >
        <h2
          className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl"
          id="bottom-cta-heading"
        >
          {t("bottomCtaTitle")}
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-fg-2 sm:text-base">
          {t("bottomCtaDescription")}
        </p>
        <Link
          className="mt-8 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-fg px-6 text-sm font-medium text-bg no-underline transition-opacity hover:opacity-88 hover:no-underline"
          href="/app"
        >
          <span>{t("bottomCtaButton")}</span>
          <ArrowRightIcon size={15} />
        </Link>
      </section>
    </div>
  );
}
