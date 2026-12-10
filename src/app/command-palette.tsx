"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useUiStore } from "@/stores";
import { SearchIcon } from "./icons";

export function CommandPalette() {
  const router = useRouter();
  const t = useTranslations("commandPalette");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLFormElement>(null);
  const wasOpenRef = useRef(false);

  const open = useUiStore((state) => state.commandPaletteOpen);
  const query = useUiStore((state) => state.commandPaletteQuery);
  const openCommandPalette = useUiStore((state) => state.openCommandPalette);
  const closeCommandPalette = useUiStore((state) => state.closeCommandPalette);
  const setQuery = useUiStore((state) => state.setCommandPaletteQuery);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openCommandPalette();
      }
      if (event.key === "Escape") closeCommandPalette();
      if (open && event.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>("button, input, a[href]"));
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeCommandPalette, open, openCommandPalette]);

  useEffect(() => {
    if (open) dialogRef.current?.querySelector<HTMLElement>("input")?.focus();
    else if (wasOpenRef.current) triggerRef.current?.focus();
    wasOpenRef.current = open;
  }, [open]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    closeCommandPalette();
    router.push(value ? `/archives?q=${encodeURIComponent(value)}` : "/archives");
  }

  return (
    <>
      <button
        ref={triggerRef}
        aria-label={t("openSearch")}
        className="cmdk-btn"
        onClick={openCommandPalette}
        type="button"
      >
        <SearchIcon size={13} />
        <span className="cmdk-label">{t("triggerLabel")}</span>
        <kbd style={{ marginLeft: "auto" }}>Ctrl K</kbd>
      </button>
      {open ? (
        <div
          aria-label={t("dialogLabel")}
          aria-modal="true"
          className="palette-backdrop"
          onClick={closeCommandPalette}
          role="dialog"
        >
          <form ref={dialogRef} className="palette" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
            <label className="sr-only" htmlFor="command-search">{t("inputLabel")}</label>
            <div className="palette-head">
              <SearchIcon size={15} />
              <input
                autoFocus
                id="command-search"
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("placeholder")}
                value={query}
              />
              <kbd>Esc</kbd>
            </div>
            <div className="palette-list">
              <button className="palette-item" type="submit">{t("viewResults")} <kbd>Enter</kbd></button>
              <Link className="palette-item" href="/app" onClick={closeCommandPalette}>{t("goRegister")}</Link>
              <Link className="palette-item" href="/library" onClick={closeCommandPalette}>{t("goLibrary")}</Link>
              <Link className="palette-item" href="/settings" onClick={closeCommandPalette}>{t("goSettings")}</Link>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
