"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useViewPreference } from "@/app/use-preferences";
import { BILLING_SETTINGS_HREF } from "@/lib/billing/presentation";

type View = "rendered" | "readable" | "original";

export function ArchiveViewer({
  archiveId,
  readableHtml,
  hasRendered = false,
  isPro = false,
}: {
  archiveId: string;
  readableHtml: string | null;
  hasRendered?: boolean;
  isPro?: boolean;
}) {
  const views = useMemo<View[]>(() => ["rendered", "readable", "original"], []);
  const { preference, ready, setPreference } = useViewPreference();
  const [selected, setSelected] = useState<View>(hasRendered ? "rendered" : "readable");
  useEffect(() => {
    if (!ready) return;
    if (preference === "rendered" && !hasRendered) {
      setSelected("readable");
      return;
    }
    if (views.includes(preference)) setSelected(preference);
  }, [hasRendered, preference, ready, views]);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function selectFromKeyboard(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % views.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + views.length) % views.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = views.length - 1;
    else return;
    event.preventDefault();
    selectView(views[next]);
    tabRefs.current[next]?.focus();
  }

  function selectView(view: View) {
    setSelected(view);
    if (view !== "rendered" || hasRendered) {
      setPreference(view);
    }
  }

  const label = (view: View) => view === "rendered" ? "렌더링 결과" : view === "readable" ? "읽기" : "원문";

  return (
    <section aria-label="저장된 페이지" className="card archive-viewer">
      <div className="card-head">
        <div className="seg archive-tabs" role="tablist" aria-label="열람 방식" aria-orientation="horizontal">
          {views.map((view, index) => (
            <button
              key={view}
              ref={(node) => { tabRefs.current[index] = node; }}
              id={`${view}-tab`}
              type="button"
              role="tab"
              className={selected === view ? "active" : ""}
              aria-controls={`${view}-panel`}
              aria-selected={selected === view}
              tabIndex={selected === view ? 0 : -1}
              onClick={() => selectView(view)}
              onKeyDown={(event) => selectFromKeyboard(event, index)}
            >
              {label(view)}
              {view === "rendered" && !hasRendered && !isPro ? <span className="badge badge-accent" style={{ marginLeft: 6 }}>Pro</span> : null}
            </button>
          ))}
        </div>
      </div>

      <div id="rendered-panel" role="tabpanel" aria-labelledby="rendered-tab" hidden={selected !== "rendered"}>
        {hasRendered ? (
          selected === "rendered" ? (
            <iframe
              className="snapshot-frame"
              src={`/archives/${encodeURIComponent(archiveId)}/rendered`}
              sandbox="allow-same-origin"
              referrerPolicy="no-referrer"
              title="보관된 페이지 렌더링 결과"
            />
          ) : null
        ) : isPro ? (
          <div className="card-body">
            <p role="status"><strong>이 아카이브에는 렌더링 스냅샷이 저장되어 있지 않습니다.</strong></p>
            <p className="muted mt-2">
              Free 플랜에서 저장되었거나 렌더링 캡처가 생략된 아카이브입니다. 읽기 탭 또는 원문 탭에서 보관된 내용을 확인할 수 있습니다.
            </p>
            <div className="upgrade-callout-actions">
              <button className="btn btn-sm" onClick={() => selectView("readable")} type="button">
                읽기 탭으로 이동
              </button>
            </div>
          </div>
        ) : (
          <div className="card-body">
            <p className="badge badge-accent" style={{ marginBottom: 8 }}>Pro 기능</p>
            <p role="status"><strong>브라우저 렌더링 캡처는 Pro 플랜에서 제공됩니다.</strong></p>
            <p className="muted mt-2">
              이 아카이브에는 렌더링 스냅샷이 저장되어 있지 않습니다. 읽기 탭 또는 원문 탭에서 보관된 내용을 확인할 수 있습니다.
            </p>
            <p className="dim text-xs mt-2">
              Pro 플랜으로 업그레이드하면 JavaScript로 렌더링되는 페이지와 스타일·글꼴까지 그대로 보존할 수 있습니다.
            </p>
            <div className="upgrade-callout-actions">
              <a className="btn btn-primary btn-sm" href={BILLING_SETTINGS_HREF}>
                Pro 플랜 업그레이드
              </a>
              <button className="btn btn-ghost btn-sm" onClick={() => selectView("readable")} type="button">
                읽기 탭으로 이동
              </button>
            </div>
          </div>
        )}
      </div>

      <div id="readable-panel" role="tabpanel" aria-labelledby="readable-tab" hidden={selected !== "readable"}>
        {readableHtml === null ? (
          <div className="card-body">
            <p className="muted" role="status">이 보관본에는 읽기용 본문이 없습니다. 원문 탭에서 확인해 주세요.</p>
          </div>
        ) : (
          /* Trust boundary: this HTML is generated at capture time by createReadableHtml's strict allow-list. */
          <div
            className="readable"
            dangerouslySetInnerHTML={{ __html: readableHtml }}
          />
        )}
      </div>

      <div id="original-panel" role="tabpanel" aria-labelledby="original-tab" hidden={selected !== "original"}>
        {selected === "original" ? (
          <iframe
            className="snapshot-frame"
            src={`/archives/${encodeURIComponent(archiveId)}/original`}
            sandbox="allow-same-origin"
            referrerPolicy="no-referrer"
            title="보관된 페이지 원문"
          />
        ) : null}
      </div>
    </section>
  );
}
