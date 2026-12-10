"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ThemeToggle } from "@/app/theme-toggle";
import { useViewPreference } from "@/app/use-preferences";
import { LanguageSwitcher } from "@/components/language-switcher";
import type { ViewPreference } from "@/lib/preferences";

const VIEWS: Array<{ value: ViewPreference; key: "viewRendered" | "viewReadable" | "viewOriginal" }> = [
  { value: "rendered", key: "viewRendered" },
  { value: "readable", key: "viewReadable" },
  { value: "original", key: "viewOriginal" },
];

export default function SettingsPage() {
  const t = useTranslations("settings");
  const { preference, ready, setPreference } = useViewPreference();
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (saved) {
      const timer = setTimeout(() => setSaved(false), 1800);
      return () => clearTimeout(timer);
    }
  }, [saved]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t("title")}</h1>
          <p>{t("subtitle")}</p>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 720 }}>
        <div className="card-head">{t("themeTitle")}</div>
        <div className="card-body">
          <p className="dim text-xs" style={{ marginBottom: 9 }}>{t("themeDescription")}</p>
          <div style={{ maxWidth: 200 }}><ThemeToggle /></div>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 720 }}>
        <div className="card-head">{t("languageTitle")}</div>
        <div className="card-body">
          <p className="dim text-xs" style={{ marginBottom: 9 }}>{t("languageDescription")}</p>
          <div style={{ maxWidth: 200 }}><LanguageSwitcher compact /></div>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 720 }}>
        <div className="card-head">{t("defaultViewTitle")}</div>
        <div className="card-body">
          <fieldset disabled={!ready} style={{ padding: 0, margin: 0, border: 0 }}>
            <legend className="dim text-xs" style={{ marginBottom: 9, padding: 0 }}>
              {t("defaultViewDescription")}
            </legend>
            <div className="view-options">
              {VIEWS.map((view) => (
                <label className={`view-option${preference === view.value ? " view-option-active" : ""}`} key={view.value}>
                  <input
                    checked={preference === view.value}
                    name="default-view"
                    onChange={() => { setPreference(view.value); setSaved(true); }}
                    type="radio"
                    value={view.value}
                  />
                  <span>{t(view.key)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </div>

      {saved ? <p aria-live="polite" className="toast">{t("savedToast")}</p> : null}
    </div>
  );
}
