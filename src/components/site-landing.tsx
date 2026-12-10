import Link from "next/link";
import { getTranslations } from "next-intl/server";

export async function SiteLanding() {
  const t = await getTranslations("site");

  const features = [
    { title: t("feature1Title"), description: t("feature1Description") },
    { title: t("feature2Title"), description: t("feature2Description") },
    { title: t("feature3Title"), description: t("feature3Description") },
  ];

  return (
    <div className="site-landing">
      <section className="site-hero">
        <span className="badge badge-accent">{t("badge")}</span>
        <h1>{t("heroTitle")}</h1>
        <p className="site-hero-description">{t("heroDescription")}</p>
        <div className="site-hero-actions">
          <Link className="btn btn-primary" href="/app">{t("primaryCta")}</Link>
          <Link className="btn" href="/archives">{t("secondaryCta")}</Link>
        </div>
      </section>

      <section aria-labelledby="site-features-heading" className="site-features">
        <h2 id="site-features-heading">{t("featuresTitle")}</h2>
        <div className="site-feature-grid">
          {features.map((feature) => (
            <article className="card card-body site-feature-card" key={feature.title}>
              <h3>{feature.title}</h3>
              <p className="muted">{feature.description}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
