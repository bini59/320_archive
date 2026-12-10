"use client";

import { useActionState, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { Folder } from "@/lib/archive/types";
import { queryKeys, useFoldersQuery } from "@/lib/query";
import { useUiStore } from "@/stores";
import { createArchiveAction, retryArchiveAction } from "./actions";
import { initialArchiveFormState } from "./archive-form-state";
import { FolderCreateModal } from "./folder-create-modal";
import { BILLING_SETTINGS_HREF } from "@/lib/billing/presentation";

const emptySubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

type ArchiveFormProps = {
  folders: Folder[];
  folderId?: string | null;
  returnTo?: string | null;
};

export function ArchiveForm({
  folders: initialFolders,
  folderId = null,
  returnTo = null,
}: ArchiveFormProps) {
  const t = useTranslations("archiveForm");
  const hydrated = useSyncExternalStore(emptySubscribe, getClientHydrated, getServerHydrated);
  const queryClient = useQueryClient();
  const { data: availableFolders = initialFolders } = useFoldersQuery(initialFolders);
  const [selectedFolderId, setSelectedFolderId] = useState(folderId ?? "");
  const [url, setUrl] = useState("");
  const [tags, setTags] = useState("");
  const [visibility, setVisibility] = useState<"private" | "public">("private");
  const [folderModalKey, setFolderModalKey] = useState(0);
  const folderSelectRef = useRef<HTMLSelectElement>(null);
  const submittedFolderRef = useRef<string | null>(null);
  const pendingRef = useRef(false);

  const folderModalOpen = useUiStore((state) => state.activeModal?.type === "create-folder");
  const openModal = useUiStore((state) => state.openModal);
  const closeModal = useUiStore((state) => state.closeModal);

  const handleFolderCreated = useCallback((folder: { id: string; name: string }) => {
    setSelectedFolderId(folder.id);
  }, []);

  const closeFolderModal = useCallback(() => {
    closeModal();
    requestAnimationFrame(() => folderSelectRef.current?.focus());
  }, [closeModal]);

  const [state, formAction, pending] = useActionState(
    createArchiveAction,
    initialArchiveFormState,
  );
  const [retryState, retryAction, retryPending] = useActionState(
    retryArchiveAction,
    initialArchiveFormState,
  );

  useEffect(() => {
    pendingRef.current = pending || retryPending;
  }, [pending, retryPending]);

  useEffect(() => {
    return () => {
      if (!pendingRef.current) return;
      if (submittedFolderRef.current) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.folders.archives(submittedFolderRef.current) });
      } else {
        void queryClient.invalidateQueries({ queryKey: queryKeys.folders.all });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.archives.lists() });
    };
  }, [queryClient]);

  useEffect(() => {
    if (!state.archiveId) return;
    const targetFolderId = state.formContext?.folderId || submittedFolderRef.current;
    if (targetFolderId) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.folders.archives(targetFolderId) });
    }
    void queryClient.invalidateQueries({ queryKey: queryKeys.archives.lists() });
  }, [queryClient, state.archiveId, state.formContext?.folderId]);

  useEffect(() => {
    if (!retryState.archiveId) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.archives.detail(retryState.archiveId) });
    if (selectedFolderId) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.folders.archives(selectedFolderId) });
    } else {
      void queryClient.invalidateQueries({ queryKey: queryKeys.folders.all });
    }
    void queryClient.invalidateQueries({ queryKey: queryKeys.archives.lists() });
  }, [queryClient, retryState.archiveId, selectedFolderId]);

  useEffect(() => {
    if (!state.formContext) return;
    setUrl(state.formContext.url);
    setTags(state.formContext.tags);
    setSelectedFolderId(state.formContext.folderId);
    setVisibility(state.formContext.visibility);
  }, [state.formContext]);

  return (
    <>
      <form
        action={formAction}
        aria-busy={pending}
        className="archive-form-fields"
        onSubmit={() => {
          submittedFolderRef.current = selectedFolderId || null;
        }}
      >
        {returnTo ? <input name="returnTo" type="hidden" value={returnTo} /> : null}
        <div className="form-row folder-picker-row archive-form-folder">
          <label className="field" htmlFor="archive-folder">
            <span className="field-label">{t("folderLabel")}</span>
            <select
              aria-describedby="archive-folder-error"
              aria-invalid={state.folderError ? true : undefined}
              className="input"
              disabled={!hydrated || pending}
              id="archive-folder"
              name="folderId"
              onChange={(event) => {
                if (event.target.value === "__new__") {
                  setFolderModalKey((key) => key + 1);
                  openModal({ type: "create-folder" });
                } else {
                  setSelectedFolderId(event.target.value);
                }
              }}
              ref={folderSelectRef}
              required
              value={selectedFolderId}
            >
              <option disabled value="">{t("folderPlaceholder")}</option>
              {availableFolders.map((folder) => (
                <option disabled={folder.id.startsWith("optimistic-")} key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
              <option value="__new__">{t("newFolderOption")}</option>
            </select>
          </label>
        </div>
        <p aria-live="polite" className="mt-2 archive-form-errors" id="archive-folder-error">
          {state.folderError ? <span className="error">{state.folderError}</span> : null}
        </p>
        <div className="field archive-form-visibility">
          <label className="field-label" htmlFor="archive-visibility">{t("visibilityLabel")}</label>
          <select
            className="input"
            disabled={!hydrated || pending}
            id="archive-visibility"
            name="visibility"
            onChange={(event) => setVisibility(event.target.value === "public" ? "public" : "private")}
            value={visibility}
          >
            <option value="private">{t("visibilityPrivate")}</option>
            <option value="public">{t("visibilityPublic")}</option>
          </select>
        </div>
        <div className="field archive-form-url">
          <label className="field-label" htmlFor="archive-url">{t("urlLabel")}</label>
          <p className="dim text-xs" id="archive-url-description">
            {t("urlDescription")}
          </p>
        </div>
        <div className="form-row archive-form-url-row">
          <input
            aria-describedby="archive-url-description archive-url-error"
            aria-invalid={state.error ? true : undefined}
            className="input mono"
            id="archive-url"
            maxLength={8192}
            name="url"
            placeholder="https://example.com/article"
            required
            disabled={!hydrated || pending}
            onChange={(event) => setUrl(event.target.value)}
            value={url}
            type="url"
          />
          <button aria-describedby={pending ? "archive-pending-status" : undefined} className="btn btn-primary" disabled={!hydrated || pending} type="submit">
            {pending ? t("submitting") : t("submit")}
          </button>
        </div>
        {pending ? <p className="muted archive-pending-status" id="archive-pending-status" role="status">{t("pendingStatus")}</p> : null}
        <div className="archive-form-errors">
          <p aria-live="polite" id="archive-url-error">
            {state.error ? <span className="error">{state.error}</span> : null}
          </p>
          {state.errorKind ? (
            state.upgradeRequired ? (
              <div className="upgrade-callout" role="status">
                <span>플랜 한도에 도달했습니다. 기존 항목을 정리하거나 Pro 플랜으로 업그레이드하면 계속 이용할 수 있습니다.</span>
                <a className="btn btn-primary btn-sm" href={BILLING_SETTINGS_HREF}>Pro 업그레이드</a>
              </div>
            ) : (
              <p className="dim text-xs" role="status">
                {state.errorKind === "quota"
                  ? t("errorQuota")
                  : state.errorKind === "rate"
                    ? t("errorRate")
                    : state.errorKind === "concurrency"
                      ? t("errorConcurrency")
                      : state.errorKind === "permanent"
                        ? t("errorPermanent")
                        : t("errorTransient")}
              </p>
            )
          ) : null}
          {state.archiveId && state.retryable ? (
            <div className="archive-action-row">
              <input name="archiveId" type="hidden" value={state.archiveId} />
              <button className="btn btn-sm" disabled={retryPending} formAction={retryAction} type="submit">
                {retryPending ? t("retrying") : t("retry")}
              </button>
              <span className="muted text-xs">{t("retryHint")}</span>
            </div>
          ) : null}
          {retryState.error ? <p aria-live="polite" className="error" role="status">{retryState.error}</p> : null}
          {retryState.upgradeRequired ? (
            <div className="upgrade-callout" role="status">
              <span>플랜 한도에 도달했습니다. Pro 플랜으로 업그레이드하면 계속 이용할 수 있습니다.</span>
              <a className="btn btn-primary btn-sm" href={BILLING_SETTINGS_HREF}>Pro 업그레이드</a>
            </div>
          ) : null}
        </div>
        <div className="field archive-form-tags">
          <label className="field-label" htmlFor="archive-tags">
            {t("tagsLabel")} <span className="dim">{t("optional")}</span>
          </label>
          <p className="dim text-xs" id="archive-tags-description">
            {t("tagsDescription")}
          </p>
          <input
            aria-describedby="archive-tags-description archive-tags-error"
            aria-invalid={state.tagError ? true : undefined}
            className="input"
            id="archive-tags"
            maxLength={329}
            name="tags"
            placeholder={t("tagsPlaceholder")}
            disabled={!hydrated || pending}
            onChange={(event) => setTags(event.target.value)}
            value={tags}
            type="text"
          />
          <p aria-live="polite" id="archive-tags-error">
            {state.tagError ? <span className="error">{state.tagError}</span> : null}
          </p>
        </div>
      </form>
      <FolderCreateModal
        key={folderModalKey}
        onClose={closeFolderModal}
        onCreated={handleFolderCreated}
        open={folderModalOpen}
      />
    </>
  );
}
