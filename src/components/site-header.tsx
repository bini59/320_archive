"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ThemeToggle } from "@/app/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { extractRouteLocale } from "@/i18n/config";

export function SiteHeader() {
  const pathname = usePathname();
  const tCommon = useTranslations("common");
  const tNav = useTranslations("nav");
  const routeLocale = extractRouteLocale(pathname);
  const homeHref = routeLocale ? `/${routeLocale}` : "/";

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-8">
        <div className="flex items-center gap-6">
          <Link
            className="inline-flex items-center gap-2.5 font-semibold tracking-tight text-fg no-underline hover:no-underline"
            href={homeHref}
          >
            <img
              alt=""
              className="size-7 rounded-md object-cover"
              height={28}
              src="https://static.bini59.dev/logo/logo-128.png"
              width={28}
            />
            <span className="text-[15px]">{tCommon("brand")}</span>
          </Link>

          <nav aria-label={tNav("mainNav")} className="hidden items-center gap-5 md:flex">
            <Link
              className="text-sm text-fg-2 no-underline transition-colors hover:text-fg hover:no-underline"
              href={`${homeHref}#features`}
            >
              {tNav("features")}
            </Link>
            <Link
              className="text-sm text-fg-2 no-underline transition-colors hover:text-fg hover:no-underline"
              href={`${homeHref}#pricing`}
            >
              {tNav("pricing")}
            </Link>
            <Link
              className="text-sm text-fg-2 no-underline transition-colors hover:text-fg hover:no-underline"
              href={`${homeHref}#faq`}
            >
              {tNav("faq")}
            </Link>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <LanguageSwitcher />
          <div className="w-[86px]">
            <ThemeToggle />
          </div>
          <Link
            className="inline-flex h-8 items-center justify-center rounded-lg bg-fg px-3.5 text-xs font-medium whitespace-nowrap text-bg no-underline transition-opacity hover:opacity-88 hover:no-underline sm:text-[13px]"
            href="/app"
          >
            {tCommon("openApp")}
          </Link>
        </div>
      </div>
    </header>
  );
}
