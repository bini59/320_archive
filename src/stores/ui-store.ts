"use client";

import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";

export const UI_STORAGE_KEY = "archive.ui";

export type ListViewMode = "grid" | "list";
export type ListSortOrder = "newest" | "oldest" | "title";
export type ListVisibilityFilter = "all" | "public" | "private";

export type ActiveModal =
  | { type: "create-folder" }
  | { type: "rename-folder"; folderId: string; currentName: string }
  | { type: "delete-folder"; folderId: string; folderName: string };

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
      // Ignore storage quota or private mode errors.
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

export interface UiState {
  sidebarCollapsed: boolean;
  mobileDrawerOpen: boolean;
  commandPaletteOpen: boolean;
  commandPaletteQuery: string;
  activeModal: ActiveModal | null;
  listViewMode: ListViewMode;
  listSort: ListSortOrder;
  listVisibilityFilter: ListVisibilityFilter;

  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  openMobileDrawer: () => void;
  closeMobileDrawer: () => void;
  setMobileDrawerOpen: (open: boolean) => void;
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
  toggleCommandPalette: () => void;
  setCommandPaletteQuery: (query: string) => void;
  openModal: (modal: ActiveModal) => void;
  closeModal: () => void;
  setListViewMode: (mode: ListViewMode) => void;
  setListSort: (sort: ListSortOrder) => void;
  setListVisibilityFilter: (filter: ListVisibilityFilter) => void;
  resetListFilters: () => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileDrawerOpen: false,
      commandPaletteOpen: false,
      commandPaletteQuery: "",
      activeModal: null,
      listViewMode: "grid",
      listSort: "newest",
      listVisibilityFilter: "all",

      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      openMobileDrawer: () => set({ mobileDrawerOpen: true }),
      closeMobileDrawer: () => set({ mobileDrawerOpen: false }),
      setMobileDrawerOpen: (open) => set({ mobileDrawerOpen: open }),
      openCommandPalette: () => set({ commandPaletteOpen: true }),
      closeCommandPalette: () => set({ commandPaletteOpen: false }),
      toggleCommandPalette: () => set((state) => ({ commandPaletteOpen: !state.commandPaletteOpen })),
      setCommandPaletteQuery: (query) => set({ commandPaletteQuery: query }),
      openModal: (modal) => set({ activeModal: modal }),
      closeModal: () => set({ activeModal: null }),
      setListViewMode: (mode) => set({ listViewMode: mode }),
      setListSort: (sort) => set({ listSort: sort }),
      setListVisibilityFilter: (filter) => set({ listVisibilityFilter: filter }),
      resetListFilters: () => set({ listSort: "newest", listVisibilityFilter: "all" }),
    }),
    {
      name: UI_STORAGE_KEY,
      skipHydration: true,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        listViewMode: state.listViewMode,
        listSort: state.listSort,
      }),
    },
  ),
);
