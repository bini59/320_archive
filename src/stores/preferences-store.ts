"use client";

import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import {
  DEFAULT_THEME_PREFERENCE,
  DEFAULT_VIEW_PREFERENCE,
  THEME_STORAGE_KEY,
  VIEW_STORAGE_KEY,
  parseThemePreference,
  parseViewPreference,
  readStoredPreference,
  writeStoredPreference,
  type ThemePreference,
  type ViewPreference,
} from "@/lib/preferences";

export const PREFERENCES_STORAGE_KEY = "archive.preferences";

const safeLocalStorage: StateStorage = {
  getItem: (name) => {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(name, value);
    } catch {
      // Private browsing or quota limits must not break interactions.
    }
  },
  removeItem: (name) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(name);
    } catch {
      // Ignore storage removal errors.
    }
  },
};

export interface PreferencesState {
  theme: ThemePreference;
  defaultView: ViewPreference;
  systemDark: boolean;
  hydrated: boolean;
  setTheme: (theme: ThemePreference) => void;
  setDefaultView: (view: ViewPreference) => void;
  setSystemDark: (systemDark: boolean) => void;
  setHydrated: (hydrated: boolean) => void;
  resetPreferences: () => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: DEFAULT_THEME_PREFERENCE,
      defaultView: DEFAULT_VIEW_PREFERENCE,
      systemDark: false,
      hydrated: false,
      setTheme: (theme) => {
        const parsed = parseThemePreference(theme);
        if (typeof window !== "undefined") {
          writeStoredPreference(THEME_STORAGE_KEY, parsed);
        }
        set({ theme: parsed });
      },
      setDefaultView: (view) => {
        const parsed = parseViewPreference(view);
        if (typeof window !== "undefined") {
          writeStoredPreference(VIEW_STORAGE_KEY, parsed);
        }
        set({ defaultView: parsed });
      },
      setSystemDark: (systemDark) => set({ systemDark }),
      setHydrated: (hydrated) => set({ hydrated }),
      resetPreferences: () => {
        if (typeof window !== "undefined") {
          writeStoredPreference(THEME_STORAGE_KEY, DEFAULT_THEME_PREFERENCE);
          writeStoredPreference(VIEW_STORAGE_KEY, DEFAULT_VIEW_PREFERENCE);
        }
        set({
          theme: DEFAULT_THEME_PREFERENCE,
          defaultView: DEFAULT_VIEW_PREFERENCE,
        });
      },
    }),
    {
      name: PREFERENCES_STORAGE_KEY,
      skipHydration: true,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({
        theme: state.theme,
        defaultView: state.defaultView,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        if (typeof window !== "undefined") {
          const hasStoredBundle = safeLocalStorage.getItem(PREFERENCES_STORAGE_KEY) !== null;
          if (!hasStoredBundle) {
            const legacyTheme = readStoredPreference(
              THEME_STORAGE_KEY,
              parseThemePreference,
              DEFAULT_THEME_PREFERENCE,
            );
            const legacyView = readStoredPreference(
              VIEW_STORAGE_KEY,
              parseViewPreference,
              DEFAULT_VIEW_PREFERENCE,
            );
            if (legacyTheme !== state.theme) state.setTheme(legacyTheme);
            if (legacyView !== state.defaultView) state.setDefaultView(legacyView);
          } else {
            // Keep legacy keys synchronized for THEME_BOOT_SCRIPT before React mounts.
            writeStoredPreference(THEME_STORAGE_KEY, parseThemePreference(state.theme));
            writeStoredPreference(VIEW_STORAGE_KEY, parseViewPreference(state.defaultView));
          }
        }
        state.setHydrated(true);
      },
    },
  ),
);
