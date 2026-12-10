"use client";

import { useActionState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { retryArchiveAction } from "@/app/actions";
import { initialArchiveFormState, type ArchiveFormState } from "@/app/archive-form-state";
import { BILLING_SETTINGS_HREF } from "@/lib/billing/presentation";
import { isNextRedirectError, queryKeys } from "@/lib/query";

export function ArchiveStatusAction({ archiveId, retryable }: { archiveId: string; retryable: boolean }) {
  const queryClient = useQueryClient();
  const retryActionWithInvalidate = useCallback(
    async (previousState: ArchiveFormState, formData: FormData): Promise<ArchiveFormState> => {
      let shouldInvalidate = false;
      try {
        const nextState = await retryArchiveAction(previousState, formData);
        if (!nextState || Boolean(nextState.archiveId)) {
          shouldInvalidate = true;
        }
        return nextState;
      } catch (error) {
        if (isNextRedirectError(error)) {
          shouldInvalidate = true;
        }
        throw error;
      } finally {
        if (shouldInvalidate) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.archives.detail(archiveId) });
          void queryClient.invalidateQueries({ queryKey: queryKeys.archives.lists() });
          void queryClient.invalidateQueries({ queryKey: queryKeys.folders.all });
        }
      }
    },
    [archiveId, queryClient],
  );
  const [state, action, pending] = useActionState(retryActionWithInvalidate, initialArchiveFormState);

  if (!retryable && !state.error) {
    return <p className="muted" role="status">입력한 URL이나 보관 조건을 확인한 뒤 새 URL로 다시 등록해 주세요.</p>;
  }

  return (
    <div className="archive-status-action">
      <p className="muted">일시적인 문제라면 같은 아카이브에서 다시 시도할 수 있습니다.</p>
      <form action={action}>
        <input name="archiveId" type="hidden" value={archiveId} />
        <button className="btn btn-primary" disabled={pending} type="submit">
          {pending ? "다시 시도 중…" : "다시 시도"}
        </button>
      </form>
      {pending ? <p className="muted" role="status">캡처하고 저장하는 중입니다. 진행률은 표시하지 않으며 새로고침하지 않아도 됩니다.</p> : null}
      {state.error ? <p aria-live="polite" className="error" role="status">{state.error}</p> : null}
      {state.upgradeRequired ? (
        <div className="upgrade-callout" role="status">
          <span>플랜 한도에 도달했습니다. Pro 플랜으로 업그레이드하면 계속 이용할 수 있습니다.</span>
          <a className="btn btn-primary btn-sm" href={BILLING_SETTINGS_HREF}>Pro 업그레이드</a>
        </div>
      ) : null}
    </div>
  );
}
