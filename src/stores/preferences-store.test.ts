import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_THEME_PREFERENCE, DEFAULT_VIEW_PREFERENCE } from "@/lib/preferences";
import { usePreferencesStore } from "./preferences-store";

describe("usePreferencesStore", () => {
  beforeEach(() => {
    usePreferencesStore.setState({
      theme: DEFAULT_THEME_PREFERENCE,
      defaultView: DEFAULT_VIEW_PREFERENCE,
      systemDark: false,
      hydrated: false,
    });
  });

  it("updates theme and defaultView with validation fallback", () => {
    usePreferencesStore.getState().setTheme("dark");
    usePreferencesStore.getState().setDefaultView("readable");

    expect(usePreferencesStore.getState().theme).toBe("dark");
    expect(usePreferencesStore.getState().defaultView).toBe("readable");

    usePreferencesStore.getState().setTheme("invalid" as never);
    usePreferencesStore.getState().setDefaultView("invalid" as never);

    expect(usePreferencesStore.getState().theme).toBe(DEFAULT_THEME_PREFERENCE);
    expect(usePreferencesStore.getState().defaultView).toBe(DEFAULT_VIEW_PREFERENCE);
  });

  it("tracks runtime systemDark and hydrated flags separately from persisted preferences", () => {
    usePreferencesStore.getState().setSystemDark(true);
    usePreferencesStore.getState().setHydrated(true);

    expect(usePreferencesStore.getState().systemDark).toBe(true);
    expect(usePreferencesStore.getState().hydrated).toBe(true);
  });

  it("resets preferences to defaults", () => {
    usePreferencesStore.getState().setTheme("light");
    usePreferencesStore.getState().setDefaultView("original");

    usePreferencesStore.getState().resetPreferences();

    expect(usePreferencesStore.getState().theme).toBe(DEFAULT_THEME_PREFERENCE);
    expect(usePreferencesStore.getState().defaultView).toBe(DEFAULT_VIEW_PREFERENCE);
  });
});
