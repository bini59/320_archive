"use client";

import { useTranslations } from "next-intl";
import { useThemePreference } from "./use-preferences";
import { MoonIcon, SunIcon, SystemIcon } from "./icons";
import type { ThemePreference } from "@/lib/preferences";

const OPTIONS: Array<{
  value: ThemePreference;
  labelKey: "light" | "dark" | "system";
  ariaKey: "lightLabel" | "darkLabel" | "systemLabel";
  Icon: React.ComponentType<{ size?: number }>;
}> = [
  { value: "light", labelKey: "light", ariaKey: "lightLabel", Icon: SunIcon },
  { value: "dark", labelKey: "dark", ariaKey: "darkLabel", Icon: MoonIcon },
  { value: "system", labelKey: "system", ariaKey: "systemLabel", Icon: SystemIcon },
];

export function ThemeToggle() {
  const t = useTranslations("theme");
  const { preference, ready, setPreference } = useThemePreference();
  return (
    <div aria-label={t("label")} className="seg theme-seg" role="radiogroup">
      {OPTIONS.map(({ value, labelKey, ariaKey, Icon }) => {
        const label = t(labelKey);
        return (
          <button
            aria-checked={preference === value}
            aria-label={t(ariaKey)}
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
