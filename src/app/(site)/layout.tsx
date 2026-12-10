import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/language-switcher";

export default async function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const t = await getTranslations("common");

  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="site-header-inner">
          <Link className="site-brand" href="/">
            <img
              alt=""
              className="site-brand-mark"
              height={24}
              src="https://static.bini59.dev/logo/logo-128.png"
              width={24}
            />
            <span>{t("brand")}</span>
          </Link>
          <div className="site-header-actions">
            <LanguageSwitcher compact />
            <Link className="btn btn-primary" href="/app">{t("openApp")}</Link>
          </div>
        </div>
      </header>
      <main className="site-main">{children}</main>
    </div>
  );
}
