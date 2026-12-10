import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import en from "../../messages/en.json";
import ko from "../../messages/ko.json";
import ja from "../../messages/ja.json";
import zh from "../../messages/zh.json";
import { isLocale, LOCALE_COOKIE, LOCALE_HEADER, resolveLocale, type Locale } from "./config";

const MESSAGES: Record<Locale, typeof en> = { en, ko, ja, zh };

export function getMessagesForLocale(locale: Locale): typeof en {
  return MESSAGES[locale];
}

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  if (isLocale(requested)) {
    return {
      locale: requested,
      messages: getMessagesForLocale(requested),
    };
  }

  const headerStore = await headers();
  const cookieStore = await cookies();

  const locale = resolveLocale({
    routeLocale: headerStore.get(LOCALE_HEADER),
    cookieLocale: cookieStore.get(LOCALE_COOKIE)?.value,
    acceptLanguage: headerStore.get("accept-language"),
  });

  return {
    locale,
    messages: getMessagesForLocale(locale),
  };
});
