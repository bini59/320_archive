"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { BILLING_SETTINGS_HREF } from "@/lib/billing/presentation";
import { ApiError, useCreateFolderMutation } from "@/lib/query";
import { validateFolderName } from "./folder-form-state";

type FolderCreateModalProps = {
  open: boolean;
  onClose: () => void;
  onCreated: (folder: { id: string; name: string }) => void;
};

export function FolderCreateModal({ open, onClose, onCreated }: FolderCreateModalProps) {
  const t = useTranslations("folderModal");
  const createFolder = useCreateFolderMutation();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [upgradeRequired, setUpgradeRequired] = useState(false);
  const dialogRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.querySelector<HTMLInputElement>("input[name=name]")?.focus();
  }, [open]);

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab" || !dialogRef.current) return;
    const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>("button, input:not([type=hidden]), a[href]"));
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

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validateFolderName(name);
    if (validationError) {
      setError(validationError);
      setUpgradeRequired(false);
      return;
    }
    setError(null);
    setUpgradeRequired(false);
    try {
      const folder = await createFolder.mutateAsync(name.trim());
      setName("");
      onCreated(folder);
      onClose();
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message);
        setUpgradeRequired(Boolean(caught.details?.upgradeRequired));
      } else {
        setError("폴더를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.");
      }
    }
  }

  if (!open) return null;

  return (
    <div
      aria-label={t("dialogLabel")}
      aria-modal="true"
      className="folder-modal-backdrop"
      onClick={onClose}
      onKeyDown={handleKeyDown}
      role="dialog"
    >
      <form
        className="folder-modal"
        onClick={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
        ref={dialogRef}
      >
        <div className="folder-modal-head">
          <div>
            <p className="section-label">{t("sectionLabel")}</p>
            <h2>{t("title")}</h2>
          </div>
          <button aria-label={t("closeAria")} className="btn btn-ghost btn-sm" onClick={onClose} type="button">{t("close")}</button>
        </div>
        <label className="field" htmlFor="new-folder-name">
          <span className="field-label">{t("nameLabel")}</span>
          <input
            aria-describedby="new-folder-error"
            aria-invalid={error ? true : undefined}
            className="input"
            id="new-folder-name"
            maxLength={100}
            name="name"
            onChange={(event) => setName(event.target.value)}
            placeholder={t("namePlaceholder")}
            required
            value={name}
          />
        </label>
        <p aria-live="polite" className="folder-modal-error" id="new-folder-error">{error}</p>
        {upgradeRequired ? (
          <div className="upgrade-callout" role="status">
            <span>Pro 플랜으로 업그레이드하면 폴더를 무제한으로 만들 수 있습니다.</span>
            <a className="btn btn-primary btn-sm" href={BILLING_SETTINGS_HREF}>Pro 업그레이드</a>
          </div>
        ) : null}
        <div className="folder-modal-actions">
          <button className="btn btn-ghost" onClick={onClose} type="button">{t("cancel")}</button>
          <button className="btn btn-primary" disabled={createFolder.isPending} type="submit">
            {createFolder.isPending ? t("creating") : t("create")}
          </button>
        </div>
      </form>
    </div>
  );
}
