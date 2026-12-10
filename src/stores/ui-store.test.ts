import { beforeEach, describe, expect, it } from "vitest";
import { useUiStore } from "./ui-store";

describe("useUiStore", () => {
  beforeEach(() => {
    useUiStore.setState({
      sidebarCollapsed: false,
      mobileDrawerOpen: false,
      commandPaletteOpen: false,
      commandPaletteQuery: "",
      activeModal: null,
      listViewMode: "grid",
      listSort: "newest",
      listVisibilityFilter: "all",
    });
  });

  it("toggles sidebar collapse and mobile drawer states independently", () => {
    expect(useUiStore.getState().sidebarCollapsed).toBe(false);
    useUiStore.getState().toggleSidebar();
    expect(useUiStore.getState().sidebarCollapsed).toBe(true);
    useUiStore.getState().setSidebarCollapsed(false);
    expect(useUiStore.getState().sidebarCollapsed).toBe(false);

    useUiStore.getState().openMobileDrawer();
    expect(useUiStore.getState().mobileDrawerOpen).toBe(true);
    useUiStore.getState().closeMobileDrawer();
    expect(useUiStore.getState().mobileDrawerOpen).toBe(false);
  });

  it("manages command palette open state and search query", () => {
    useUiStore.getState().openCommandPalette();
    useUiStore.getState().setCommandPaletteQuery("next-intl");
    expect(useUiStore.getState().commandPaletteOpen).toBe(true);
    expect(useUiStore.getState().commandPaletteQuery).toBe("next-intl");

    useUiStore.getState().toggleCommandPalette();
    expect(useUiStore.getState().commandPaletteOpen).toBe(false);
  });

  it("opens and closes typed modals", () => {
    useUiStore.getState().openModal({ type: "create-folder" });
    expect(useUiStore.getState().activeModal).toEqual({ type: "create-folder" });

    useUiStore.getState().openModal({ type: "rename-folder", folderId: "f1", currentName: "Docs" });
    expect(useUiStore.getState().activeModal).toEqual({
      type: "rename-folder",
      folderId: "f1",
      currentName: "Docs",
    });

    useUiStore.getState().closeModal();
    expect(useUiStore.getState().activeModal).toBeNull();
  });

  it("updates list view mode, sort order, and visibility filter and resets filters", () => {
    useUiStore.getState().setListViewMode("list");
    useUiStore.getState().setListSort("title");
    useUiStore.getState().setListVisibilityFilter("public");

    expect(useUiStore.getState().listViewMode).toBe("list");
    expect(useUiStore.getState().listSort).toBe("title");
    expect(useUiStore.getState().listVisibilityFilter).toBe("public");

    useUiStore.getState().resetListFilters();
    expect(useUiStore.getState().listViewMode).toBe("list");
    expect(useUiStore.getState().listSort).toBe("newest");
    expect(useUiStore.getState().listVisibilityFilter).toBe("all");
  });
});
