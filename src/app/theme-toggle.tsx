"use client";

import { useTranslations } from "next-intl";
import { useThemePreference } from "./use-preferences";
import { MoonIcon, SunIcon, SystemIcon } from "./icons";
import type { ThemePreference } from "@/lib/preferences";

const OPTIONS: Array<{ value: ThemePreference; key: "light" | "dark" | "system"; Icon: React.ComponentType<{ size?: number }> }> = [
  { value: "light", key: "light", Icon: SunIcon },
  { value: "dark", key: "dark", Icon: MoonIcon },
  { value: "system", key: "system", Icon: SystemIcon },
];

export function ThemeToggle() {
  const t = useTranslations("theme");
  const { preference, ready, setPreference } = useThemePreference();
  return (
    <div aria-label={t("groupLabel")} className="seg theme-seg" role="radiogroup">
      {OPTIONS.map(({ value, key, Icon }) => {
        const label = t(key);
        return (
          <button
            aria-checked={preference === value}
            aria-label={t("optionAria", { theme: label })}
            className={preference === value ? "active" : ""}
            disabled={!ready}
            key={value}
            onClick={() => setPreference(value)}
            role="radio"
            title={label}
            type="button"
          >
            <Icon />
          </button>
        );
      })}
    </div>
  );
}
