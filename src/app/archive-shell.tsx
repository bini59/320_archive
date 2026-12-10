"use client";

import { startTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { AppShell, Badge, type AuthenticatedUser, type NavItem } from "@bini59/design";
import { LanguageSwitcher } from "@/components/language-switcher";
import type { Folder } from "@/lib/archive/types";
import { logoutAction } from "./actions";
import { Breadcrumb } from "./breadcrumb";
import { CommandPalette } from "./command-palette";
import { BoxIcon, FolderIcon, PlusIcon, SearchIcon, SettingsIcon } from "./icons";
import { activeNavId } from "./nav";
import { ThemeToggle } from "./theme-toggle";

export function ArchiveShell({
  user,
  folders,
  accountCenterUrl,
  children,
}: {
  user: AuthenticatedUser;
  folders: Folder[];
  accountCenterUrl: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const tCommon = useTranslations("common");
  const tNav = useTranslations("nav");

  const nav: NavItem[] = [
    { id: "register", label: tNav("register"), href: "/app", icon: <PlusIcon size={15} /> },
    { id: "archives", label: tNav("archives"), href: "/archives", icon: <SearchIcon size={15} /> },
    {
      id: "library",
      label: tNav("library"),
      href: "/library",
      icon: <BoxIcon size={15} />,
      badge: folders.length > 0 ? <span aria-hidden="true"><Badge tone="neutral">{folders.length}</Badge></span> : undefined,
      children: folders.map((folder) => ({
        id: `folder:${folder.id}`,
        label: folder.name,
        href: `/library/${folder.id}`,
        icon: <FolderIcon size={14} />,
      })),
    },
    { id: "settings", label: tNav("settings"), href: "/settings", icon: <SettingsIcon size={15} /> },
  ];

  return (
    <AppShell
      accountCenterUrl={accountCenterUrl}
      activeId={activeNavId(pathname)}
      brand={{
        mark: <img alt="" className="size-full object-cover" src="https://static.bini59.dev/logo/logo-128.png" />,
        name: tCommon("brand"),
        host: "archive.bini59.dev",
        href: "/app",
      }}
      crumb={<Breadcrumb folders={folders} />}
      nav={nav}
      navLabel={tNav("sectionLabel")}
      onLogout={() => startTransition(() => logoutAction())}
      profilePlacement="sidebar"
      renderLink={(item, inner) => <Link href={item.href ?? "/app"}>{inner}</Link>}
      sidebarFoot={(
        <div className="sidebar-controls">
          <LanguageSwitcher compact />
          <ThemeToggle />
        </div>
      )}
      topbarActions={<CommandPalette />}
      user={user}
    >
      {children}
    </AppShell>
  );
}
