"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRightIcon, CheckIcon } from "@/app/icons";
import { BILLING_SETTINGS_HREF, getLandingBillingParams } from "@/lib/billing/presentation";

export function PricingSection({
  appHref = "/app",
  proHref = BILLING_SETTINGS_HREF,
  defaultBilling = "annual",
}: {
  appHref?: string;
  proHref?: string;
  defaultBilling?: "monthly" | "annual";
}) {
  const t = useTranslations("site");
  const [billing, setBilling] = useState<"monthly" | "annual">(defaultBilling);
  const isAnnual = billing === "annual";
  const billingParams = getLandingBillingParams();

  const freeFeatures = [
    t("freeFeature1", {
      maxArchives: billingParams.freeMaxArchives,
      maxStorage: billingParams.freeMaxStorage,
    }),
    t("freeFeature2"),
    t("freeFeature3", { maxFolders: billingParams.freeMaxFolders }),
  ];
  const proFeatures = [
    t("proFeature1", { maxStorage: billingParams.proMaxStorage }),
    t("proFeature2"),
    t("proFeature3"),
  ];

  return (
    <section
      aria-labelledby="pricing-heading"
      className="scroll-mt-20 border-t border-line bg-bg"
      id="pricing"
    >
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold text-accent">{t("pricingEyebrow")}</p>
          <h2
            className="mt-3 text-2xl font-semibold tracking-tight text-fg sm:text-4xl"
            id="pricing-heading"
          >
            {t("pricingTitle")}
          </h2>
          <p className="mt-4 text-sm leading-7 text-fg-2 sm:text-base">
            {t("pricingDescription")}
          </p>

          <div
            aria-label={t("billingToggleLabel")}
            className="mt-8 inline-flex items-center rounded-full border border-line bg-panel p-1"
            role="group"
          >
            <button
              aria-pressed={!isAnnual}
              className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                !isAnnual
                  ? "bg-raise text-fg shadow-xs"
                  : "text-fg-2 hover:text-fg"
              }`}
              onClick={() => setBilling("monthly")}
              type="button"
            >
              {t("billingMonthly")}
            </button>
            <button
              aria-pressed={isAnnual}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                isAnnual
                  ? "bg-raise text-fg shadow-xs"
                  : "text-fg-2 hover:text-fg"
              }`}
              onClick={() => setBilling("annual")}
              type="button"
            >
              <span>{t("billingAnnual")}</span>
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">
                {t("billingSaveBadge", { percent: billingParams.discountPercent })}
              </span>
            </button>
          </div>
        </div>

        <div className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-2">
          <article className="flex flex-col rounded-2xl border border-line bg-panel p-6 sm:p-8">
            <div>
              <h3 className="text-lg font-semibold text-fg">{t("freePlanName")}</h3>
              <p className="mt-2 text-sm leading-6 text-fg-2">
                {t("freePlanDescription")}
              </p>
            </div>
            <div className="mt-6 flex items-baseline gap-1.5">
              <span className="nums text-4xl font-semibold tracking-tight text-fg">$0</span>
              <span className="text-sm text-fg-2">
                {isAnnual ? t("perYear") : t("perMonth")}
              </span>
            </div>
            <p aria-hidden="true" className="mt-2 min-h-5 text-xs text-fg-3">
              &nbsp;
            </p>
            <ul className="mt-6 flex-1 space-y-3 text-sm text-fg">
              {freeFeatures.map((feature) => (
                <li className="flex items-start gap-2.5" key={feature}>
                  <span className="mt-0.5 shrink-0 text-accent">
                    <CheckIcon size={16} />
                  </span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            <Link
              className="mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line-strong bg-raise px-4 text-sm font-medium text-fg no-underline transition-colors hover:bg-panel-2 hover:no-underline"
              href={appHref}
            >
              {t("freeCta")}
            </Link>
          </article>

          <article className="relative flex flex-col rounded-2xl border-2 border-accent bg-panel p-6 shadow-panel sm:p-8">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-semibold text-fg">{t("proPlanName")}</h3>
              <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
                {t("proPlanBadge")}
              </span>
            </div>
            <p className="mt-2 text-sm leading-6 text-fg-2">
              {t("proPlanDescription")}
            </p>
            <div className="mt-6 flex items-baseline gap-1.5">
              <span className="nums text-4xl font-semibold tracking-tight text-fg">
                {isAnnual ? `$${billingParams.yearlyPrice}` : `$${billingParams.monthlyPrice}`}
              </span>
              <span className="text-sm text-fg-2">
                {isAnnual ? t("perYear") : t("perMonth")}
              </span>
            </div>
            <p className="mt-2 min-h-5 text-xs text-fg-2">
              {isAnnual
                ? t("proBilledAnnuallyNote", {
                    yearlyPrice: billingParams.yearlyPrice,
                    monthlyEquivalent: billingParams.monthlyEquivalent,
                  })
                : t("proAnnualOptionNote", {
                    yearlyPrice: billingParams.yearlyPrice,
                    percent: billingParams.discountPercent,
                  })}
            </p>
            <div className="mt-6 flex-1">
              <p className="text-xs font-medium text-fg-3">{t("proEverythingInFree")}</p>
              <ul className="mt-3 space-y-3 text-sm text-fg">
                {proFeatures.map((feature) => (
                  <li className="flex items-start gap-2.5" key={feature}>
                    <span className="mt-0.5 shrink-0 text-accent">
                      <CheckIcon size={16} />
                    </span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Link
              className="mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-fg px-4 text-sm font-medium text-bg no-underline transition-opacity hover:opacity-88 hover:no-underline"
              data-billing-interval={isAnnual ? "year" : "month"}
              data-plan="pro"
              href={proHref}
            >
              <span>{t("proCta")}</span>
              <ArrowRightIcon size={15} />
            </Link>
            <p className="mt-3 text-center text-xs text-fg-3">
              {t("proBillingNote")}
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
