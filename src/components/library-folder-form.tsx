"use client";

import { useActionState } from "react";
import { createFolderFormAction } from "@/app/actions";
import { initialFolderFormState } from "@/app/folder-form-state";
import { BILLING_SETTINGS_HREF } from "@/lib/billing/presentation";

export function LibraryFolderForm({ returnTo }: { returnTo?: string }) {
  const [state, formAction, pending] = useActionState(createFolderFormAction, initialFolderFormState);

  return (
    <>
      <form action={formAction} className="form-row">
        {returnTo === "/" ? <input name="returnTo" type="hidden" value="/" /> : null}
        <label className="field">
          <span className="field-label">새 폴더 이름</span>
          <input
            aria-describedby={state.error ? "library-folder-error" : undefined}
            aria-invalid={state.error ? true : undefined}
            className="input"
            disabled={pending}
            maxLength={100}
            name="name"
            placeholder="새 폴더 이름"
            required
          />
        </label>
        <button className="btn" disabled={pending} type="submit">
          {pending ? "만드는 중…" : "폴더 만들기"}
        </button>
      </form>
      {state.error ? (
        <p aria-live="polite" className="error mt-2" id="library-folder-error" role="status">
          {state.error}
        </p>
      ) : null}
      {state.upgradeRequired ? (
        <div className="upgrade-callout" role="status">
          <span>Pro 플랜으로 업그레이드하면 폴더를 무제한으로 만들 수 있습니다.</span>
          <a className="btn btn-primary btn-sm" href={BILLING_SETTINGS_HREF}>Pro 업그레이드</a>
        </div>
      ) : null}
    </>
  );
}
