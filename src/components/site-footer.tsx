"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { extractRouteLocale } from "@/i18n/config";

export function SiteFooter() {
  const pathname = usePathname();
  const tCommon = useTranslations("common");
  const tNav = useTranslations("nav");
  const tFooter = useTranslations("footer");
  const routeLocale = extractRouteLocale(pathname);
  const prefix = routeLocale ? `/${routeLocale}` : "";
  const homeHref = routeLocale ? `/${routeLocale}` : "/";

  return (
    <footer className="border-t border-line bg-bg">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-fg-2 sm:px-8">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Link
            className="inline-flex items-center gap-2 font-semibold text-fg no-underline hover:no-underline"
            href={homeHref}
          >
            <img
              alt=""
              className="size-5 rounded object-cover"
              height={20}
              src="https://static.bini59.dev/logo/logo-128.png"
              width={20}
            />
            <span>{tCommon("brand")}</span>
          </Link>
          <span className="text-xs text-fg-3">{tFooter("copyright")}</span>
        </div>

        <nav aria-label={tNav("footerNav")} className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm">
          <Link className="text-fg-2 no-underline transition-colors hover:text-fg hover:no-underline" href={`${prefix}/terms`}>
            {tFooter("terms")}
          </Link>
          <Link className="text-fg-2 no-underline transition-colors hover:text-fg hover:no-underline" href={`${prefix}/privacy`}>
            {tFooter("privacy")}
          </Link>
          <Link className="text-fg-2 no-underline transition-colors hover:text-fg hover:no-underline" href={`${prefix}/refund`}>
            {tFooter("refund")}
          </Link>
          <a
            className="text-fg-2 no-underline transition-colors hover:text-fg hover:no-underline"
            href="mailto:contact@bini59.dev"
          >
            {tFooter("contact")}
          </a>
        </nav>
      </div>
    </footer>
  );
}
