"use client";

import { useSyncExternalStore, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  extractRouteLocale,
  isLocale,
  LOCALE_COOKIE,
  LOCALE_LABELS,
  locales,
  replaceRouteLocale,
  type Locale,
} from "@/i18n/config";

const emptySubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const hydrated = useSyncExternalStore(emptySubscribe, getClientHydrated, getServerHydrated);
  const locale = useLocale();
  const t = useTranslations("languageSwitcher");
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleChange(nextValue: string) {
    if (!isLocale(nextValue) || nextValue === locale) return;
    const nextLocale: Locale = nextValue;
    document.cookie = `${LOCALE_COOKIE}=${nextLocale}; Path=/; Max-Age=31536000; SameSite=Lax`;

    startTransition(() => {
      if (extractRouteLocale(pathname)) {
        router.push(replaceRouteLocale(pathname, nextLocale));
      }
      router.refresh();
    });
  }

  return (
    <label className={compact ? "lang-switcher lang-switcher-compact" : "lang-switcher"}>
      <span className="sr-only">{t("label")}</span>
      <select
        aria-label={t("label")}
        className="input lang-select"
        disabled={!hydrated || pending}
        onChange={(event) => handleChange(event.target.value)}
        value={locale}
      >
        {locales.map((item) => (
          <option key={item} value={item}>
            {LOCALE_LABELS[item]}
          </option>
        ))}
      </select>
    </label>
  );
}
