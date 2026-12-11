import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";

export async function HomeView({ children }: { children: ReactNode }) {
  const t = await getTranslations("home");

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t("title")}</h1>
        </div>
      </div>
      <div className="page-content page-content-registration">{children}</div>
    </div>
  );
}
