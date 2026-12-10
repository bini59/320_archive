"use client";

import { startTransition, useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Badge,
  MobileNav,
  ProfileMenu,
  Sidebar,
  Topbar,
  type AuthenticatedUser,
  type NavItem,
} from "@bini59/design";
import { LanguageSwitcher } from "@/components/language-switcher";
import type { Folder } from "@/lib/archive/types";
import { useFoldersQuery } from "@/lib/query";
import { useUiStore } from "@/stores";
import { logoutAction } from "./actions";
import { Breadcrumb } from "./breadcrumb";
import { CommandPalette } from "./command-palette";
import { BoxIcon, FolderIcon, PlusIcon, SearchIcon, SettingsIcon, ShieldCheckIcon } from "./icons";
import { activeNavId } from "./nav";
import { ThemeToggle } from "./theme-toggle";

export function ArchiveShell({
  user,
  folders: initialFolders,
  accountCenterUrl,
  isAdmin = false,
  children,
}: {
  user: AuthenticatedUser;
  folders: Folder[];
  accountCenterUrl: string;
  isAdmin?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const tCommon = useTranslations("common");
  const tNav = useTranslations("nav");

  const { data: folders = initialFolders } = useFoldersQuery(initialFolders);
  const sidebarCollapsed = useUiStore((state) => state.sidebarCollapsed);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const mobileDrawerOpen = useUiStore((state) => state.mobileDrawerOpen);
  const openMobileDrawer = useUiStore((state) => state.openMobileDrawer);
  const closeMobileDrawer = useUiStore((state) => state.closeMobileDrawer);
  const closeModal = useUiStore((state) => state.closeModal);

  useEffect(() => {
    closeMobileDrawer();
    closeModal();
  }, [pathname, closeMobileDrawer, closeModal]);

  const nav: NavItem[] = useMemo(
    () => [
      { id: "register", label: tNav("register"), href: "/app", icon: <PlusIcon size={15} /> },
      { id: "archives", label: tNav("archives"), href: "/archives", icon: <SearchIcon size={15} /> },
      {
        id: "library",
        label: tNav("library"),
        href: "/library",
        icon: <BoxIcon size={15} />,
        badge:
          folders.length > 0 ? (
            <span aria-hidden="true">
              <Badge tone="neutral">{folders.length}</Badge>
            </span>
          ) : undefined,
        children: folders.map((folder) => {
          const isOptimistic = folder.id.startsWith("optimistic-");
          return {
            id: `folder:${folder.id}`,
            label: folder.name,
            href: isOptimistic ? undefined : `/library/${folder.id}`,
            icon: <FolderIcon size={14} />,
          };
        }),
      },
      { id: "settings", label: tNav("settings"), href: "/settings", icon: <SettingsIcon size={15} /> },
      ...(isAdmin ? [{ id: "admin", label: tNav("admin"), href: "/admin", icon: <ShieldCheckIcon size={15} /> }] : []),
    ],
    [folders, isAdmin, tNav],
  );

  const brand = useMemo(
    () => ({
      mark: <img alt="" className="size-full object-cover" src="https://static.bini59.dev/logo/logo-128.png" />,
      name: tCommon("brand"),
      host: "archive.bini59.dev",
      href: "/app",
    }),
    [tCommon],
  );

  const activeId = activeNavId(pathname);
  const onLogout = () => startTransition(() => logoutAction());
  const renderLink = (item: NavItem, inner: React.ReactNode) => {
    if (!item.href) {
      return (
        <span aria-busy="true" aria-disabled="true" className="pointer-events-none opacity-65">
          {inner}
        </span>
      );
    }
    return <Link href={item.href}>{inner}</Link>;
  };
  const sidebarFoot = (
    <div className="sidebar-controls">
      <LanguageSwitcher compact />
      <ThemeToggle />
    </div>
  );
  const profile = (
    <ProfileMenu
      accountCenterUrl={accountCenterUrl}
      key={user.userId}
      onLogout={onLogout}
      placement="sidebar"
      user={user}
    />
  );

  return (
    <div className="flex min-h-screen bg-bg" data-sidebar-collapsed={sidebarCollapsed ? "true" : "false"}>
      {!sidebarCollapsed ? (
        <Sidebar
          activeId={activeId}
          brand={brand}
          nav={nav}
          navLabel={tNav("sectionLabel")}
          profile={profile}
          renderLink={renderLink}
          sidebarFoot={sidebarFoot}
        />
      ) : null}
      <MobileNav
        activeId={activeId}
        brand={brand}
        nav={nav}
        navLabel={tNav("sectionLabel")}
        onClose={closeMobileDrawer}
        open={mobileDrawerOpen}
        profile={profile}
        renderLink={renderLink}
        sidebarFoot={sidebarFoot}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          accountCenterUrl={accountCenterUrl}
          crumb={
            <div className="flex min-w-0 items-center gap-2">
              <button
                aria-expanded={!sidebarCollapsed}
                aria-label={sidebarCollapsed ? tNav("expandSidebar") : tNav("collapseSidebar")}
                className="hidden size-7 flex-none cursor-pointer place-items-center rounded-[8px] border-0 bg-transparent text-fg-2 transition-colors hover:bg-panel hover:text-fg min-[880px]:grid"
                onClick={toggleSidebar}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  fill="none"
                  height="15"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="15"
                >
                  <rect height="18" rx="2" width="18" x="3" y="3" />
                  <line x1="9" x2="9" y1="3" y2="21" />
                </svg>
              </button>
              <Breadcrumb folders={folders} />
            </div>
          }
          onLogout={sidebarCollapsed ? onLogout : undefined}
          onMenuOpen={openMobileDrawer}
          user={user}
        >
          <CommandPalette />
          {sidebarCollapsed ? (
            <div className="hidden items-center gap-1.5 min-[880px]:flex">
              <LanguageSwitcher compact />
              <ThemeToggle />
            </div>
          ) : null}
        </Topbar>
        <main className="w-full max-w-[1240px] flex-1 px-6 pt-3 pb-[60px]">{children}</main>
      </div>
    </div>
  );
}
