import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { THEME_BOOT_SCRIPT } from "@/lib/preferences";
import "./globals.css";

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata");
  const appOrigin = process.env.APP_ORIGIN?.trim().replace(/\/$/, "") || "https://archive.bini59.dev";

  return {
    metadataBase: new URL(appOrigin),
    title: {
      default: t("title"),
      template: `%s · ${t("title")}`,
    },
    description: t("description"),
    icons: {
      icon: [
        { url: "https://static.bini59.dev/logo/logo-32.png", type: "image/png", sizes: "32x32" },
        { url: "https://static.bini59.dev/logo/logo-128.png", type: "image/png", sizes: "128x128" },
      ],
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html
      lang={locale}
      className={geistMono.variable}
      suppressHydrationWarning
    >
      <head><script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} /></head>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
