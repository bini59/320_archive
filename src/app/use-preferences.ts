"use client";

import { useEffect } from "react";
import {
  applyThemePreference,
  resolveTheme,
  type ResolvedTheme,
  type ThemePreference,
  type ViewPreference,
} from "@/lib/preferences";
import { usePreferencesStore } from "@/stores/preferences-store";

const DARK_QUERY = "(prefers-color-scheme: dark)";

export function useThemePreference(): {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  ready: boolean;
  setPreference: (next: ThemePreference) => void;
} {
  const preference = usePreferencesStore((state) => state.theme);
  const systemDark = usePreferencesStore((state) => state.systemDark);
  const ready = usePreferencesStore((state) => state.hydrated);
  const setPreference = usePreferencesStore((state) => state.setTheme);
  const setSystemDark = usePreferencesStore((state) => state.setSystemDark);
  const setHydrated = usePreferencesStore((state) => state.setHydrated);

  useEffect(() => {
    void usePreferencesStore.persist.rehydrate();
    const media = window.matchMedia(DARK_QUERY);
    setSystemDark(media.matches);
    setHydrated(true);
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [setHydrated, setSystemDark]);

  useEffect(() => {
    if (ready) applyThemePreference(preference, document.documentElement, systemDark);
  }, [preference, ready, systemDark]);

  return {
    preference,
    resolved: resolveTheme(preference, systemDark),
    ready,
    setPreference,
  };
}

export function useViewPreference(): {
  preference: ViewPreference;
  ready: boolean;
  setPreference: (next: ViewPreference) => void;
} {
  const preference = usePreferencesStore((state) => state.defaultView);
  const ready = usePreferencesStore((state) => state.hydrated);
  const setPreference = usePreferencesStore((state) => state.setDefaultView);
  const setHydrated = usePreferencesStore((state) => state.setHydrated);

  useEffect(() => {
    void usePreferencesStore.persist.rehydrate();
    setHydrated(true);
  }, [setHydrated]);

  return { preference, ready, setPreference };
}
