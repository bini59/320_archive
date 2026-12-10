"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { validateFolderName } from "@/app/folder-form-state";
import { BoxIcon } from "@/app/icons";
import type { Folder } from "@/lib/archive/types";
import { BILLING_SETTINGS_HREF } from "@/lib/billing/presentation";
import { ApiError, useCreateFolderMutation, useFoldersQuery } from "@/lib/query";

const emptySubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

export function LibraryClient({
  initialFolders,
  returnTo,
}: {
  initialFolders: Folder[];
  returnTo?: string;
}) {
  const hydrated = useSyncExternalStore(emptySubscribe, getClientHydrated, getServerHydrated);
  const router = useRouter();
  const t = useTranslations("library");
  const { data: folders = initialFolders } = useFoldersQuery(initialFolders);
  const createFolder = useCreateFolderMutation();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [upgradeRequired, setUpgradeRequired] = useState(false);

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
      if (returnTo === "/app" || returnTo === "/") {
        router.push(`/app?folderId=${encodeURIComponent(folder.id)}`);
      }
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message);
        setUpgradeRequired(Boolean(caught.details?.upgradeRequired));
      } else {
        setError("폴더를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.");
      }
    }
  }

  return (
    <>
      <div className="card">
        <div className="card-head">{t("newFolderCard")}</div>
        <div className="card-body">
          <form className="form-row" onSubmit={handleSubmit}>
            <label className="field">
              <span className="field-label">{t("newFolderLabel")}</span>
              <input
                aria-invalid={error ? true : undefined}
                className="input"
                disabled={!hydrated || createFolder.isPending}
                maxLength={100}
                name="name"
                onChange={(event) => setName(event.target.value)}
                placeholder={t("newFolderPlaceholder")}
                required
                value={name}
              />
            </label>
            <button className="btn" disabled={!hydrated || createFolder.isPending} type="submit">
              {t("createFolder")}
            </button>
          </form>
          {error ? (
            <p aria-live="polite" className="error mt-2" id="library-folder-error" role="status">
              {error}
            </p>
          ) : null}
          {upgradeRequired ? (
            <div className="upgrade-callout" role="status">
              <span>Pro 플랜으로 업그레이드하면 폴더를 무제한으로 만들 수 있습니다.</span>
              <a className="btn btn-primary btn-sm" href={BILLING_SETTINGS_HREF}>Pro 업그레이드</a>
            </div>
          ) : null}
        </div>
      </div>
      <section aria-labelledby="folder-heading" className="folder-section">
        <div className="section-heading">
          <h2 id="folder-heading">{t("foldersHeading")}</h2>
          <span className="muted nums">{t("count", { count: folders.length })}</span>
        </div>
        {folders.length ? (
          <div className="folder-grid library-folder-grid">
            {folders.map((folder) =>
              folder.id.startsWith("optimistic-") ? (
                <div aria-busy="true" className="folder-card library-folder-card opacity-70" key={folder.id}>
                  <span className="folder-icon"><BoxIcon size={20} /></span>
                  <span className="folder-name">{folder.name}</span>
                  <span className="folder-arrow" aria-hidden="true">…</span>
                </div>
              ) : (
                <Link className="folder-card library-folder-card" href={`/library/${folder.id}`} key={folder.id}>
                  <span className="folder-icon"><BoxIcon size={20} /></span>
                  <span className="folder-name">{folder.name}</span>
                  <span className="folder-arrow" aria-hidden="true">→</span>
                </Link>
              ),
            )}
          </div>
        ) : (
          <div className="card empty library-empty-state">
            <span className="empty-mark"><BoxIcon size={17} /></span>
            <strong>{t("emptyTitle")}</strong>
            <p>{t("emptyDescription")}</p>
          </div>
        )}
      </section>
    </>
  );
}
