import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_THEME_PREFERENCE,
  DEFAULT_VIEW_PREFERENCE,
  THEME_STORAGE_KEY,
  VIEW_STORAGE_KEY,
} from "@/lib/preferences";
import { PREFERENCES_STORAGE_KEY, usePreferencesStore } from "./preferences-store";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe("usePreferencesStore", () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    usePreferencesStore.setState({
      theme: DEFAULT_THEME_PREFERENCE,
      defaultView: DEFAULT_VIEW_PREFERENCE,
      systemDark: false,
      hydrated: false,
    });
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      Reflect.deleteProperty(globalThis, "window");
    } else {
      Object.defineProperty(globalThis, "window", { value: originalWindow, configurable: true, writable: true });
    }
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

  it("migrates legacy archive.theme and archive.default-view keys on rehydrate when bundle is absent", async () => {
    const localStorage = createMemoryStorage();
    localStorage.setItem(THEME_STORAGE_KEY, "dark");
    localStorage.setItem(VIEW_STORAGE_KEY, "readable");
    Object.defineProperty(globalThis, "window", { value: { localStorage }, configurable: true, writable: true });

    await usePreferencesStore.persist.rehydrate();

    expect(usePreferencesStore.getState().theme).toBe("dark");
    expect(usePreferencesStore.getState().defaultView).toBe("readable");
    expect(usePreferencesStore.getState().hydrated).toBe(true);
    expect(localStorage.getItem(PREFERENCES_STORAGE_KEY)).toContain('"theme":"dark"');
    expect(localStorage.getItem(PREFERENCES_STORAGE_KEY)).toContain('"defaultView":"readable"');
  });

  it("synchronizes legacy keys from persisted bundle on rehydrate for THEME_BOOT_SCRIPT", async () => {
    const localStorage = createMemoryStorage();
    localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({ state: { theme: "light", defaultView: "original" }, version: 0 }),
    );
    localStorage.setItem(THEME_STORAGE_KEY, "dark");
    localStorage.setItem(VIEW_STORAGE_KEY, "rendered");
    Object.defineProperty(globalThis, "window", { value: { localStorage }, configurable: true, writable: true });

    await usePreferencesStore.persist.rehydrate();

    expect(usePreferencesStore.getState().theme).toBe("light");
    expect(usePreferencesStore.getState().defaultView).toBe("original");
    expect(usePreferencesStore.getState().hydrated).toBe(true);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(localStorage.getItem(VIEW_STORAGE_KEY)).toBe("original");
  });
});
