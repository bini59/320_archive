"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { BillingInterval } from "@/lib/billing/plans";
import {
  BILLING_PRICING,
  PORTAL_HREF,
  checkoutHref,
  computeUsagePercent,
  describePlan,
  formatStorageBytes,
  usageLevel,
  type ClientBillingState,
} from "@/lib/billing/presentation";

const MAX_POLL_ATTEMPTS = 5;
const POLL_INTERVAL_MS = 2_000;

type SyncState = "idle" | "polling" | "delayed" | "confirmed";

function UsageMeter({
  label,
  valueText,
  percent,
}: {
  label: string;
  valueText: string;
  percent: number | null;
}) {
  const level = usageLevel(percent);
  return (
    <div className="usage-meter">
      <div className="usage-meter-head">
        <span className="usage-meter-label">{label}</span>
        <span className="usage-meter-value mono nums">{valueText}</span>
      </div>
      {percent !== null ? (
        <div
          aria-label={`${label} 사용률 ${percent}%`}
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={percent}
          className="usage-bar"
          role="progressbar"
        >
          <div
            className={`usage-fill${level === "danger" ? " usage-fill-danger" : level === "warn" ? " usage-fill-warn" : ""}`}
            style={{ width: `${percent}%` }}
          />
        </div>
      ) : (
        <p className="dim text-xs">무제한으로 이용할 수 있습니다.</p>
      )}
    </div>
  );
}

export function BillingDashboard({
  initial,
  checkoutSuccess = false,
}: {
  initial: ClientBillingState;
  checkoutSuccess?: boolean;
}) {
  const router = useRouter();
  const [billing, setBilling] = useState<ClientBillingState>(initial);
  const [interval, setInterval] = useState<BillingInterval>("month");
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>(() => {
    if (!checkoutSuccess) return "idle";
    return initial.plan === "pro" ? "confirmed" : "polling";
  });
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    setBilling(initial);
  }, [initial]);

  const fetchLatestEntitlement = useCallback(async (): Promise<ClientBillingState | null> => {
    try {
      const response = await fetch("/api/billing/entitlement", { cache: "no-store" });
      if (!response.ok) return null;
      return (await response.json()) as ClientBillingState;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!checkoutSuccess || syncState !== "polling") return;

    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      attempts += 1;
      const next = await fetchLatestEntitlement();
      if (cancelled) return;
      if (next) {
        setBilling(next);
        if (next.plan === "pro") {
          setSyncState("confirmed");
          router.refresh();
          return;
        }
      }
      if (attempts >= MAX_POLL_ATTEMPTS) {
        setSyncState("delayed");
        return;
      }
      timer = setTimeout(poll, POLL_INTERVAL_MS);
    };

    timer = setTimeout(poll, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [checkoutSuccess, fetchLatestEntitlement, router, syncState]);

  async function handleManualRefresh() {
    setChecking(true);
    try {
      const next = await fetchLatestEntitlement();
      if (next) {
        setBilling(next);
        if (next.plan === "pro") {
          setSyncState("confirmed");
        }
      }
      router.refresh();
    } finally {
      setChecking(false);
    }
  }

  const planInfo = describePlan(billing);
  const archivePercent = computeUsagePercent(billing.usage.archiveCount, billing.limits.maxArchives);
  const storagePercent = computeUsagePercent(billing.usage.storedBytes, billing.limits.maxStorageBytes);
  const folderPercent = computeUsagePercent(billing.usage.folderCount, billing.limits.maxFolders);

  const archiveValueText =
    billing.limits.maxArchives === null
      ? `${billing.usage.archiveCount} / 무제한`
      : `${billing.usage.archiveCount} / ${billing.limits.maxArchives}`;
  const storageValueText = `${formatStorageBytes(billing.usage.storedBytes)} / ${formatStorageBytes(billing.limits.maxStorageBytes)}`;
  const folderValueText =
    billing.limits.maxFolders === null
      ? `${billing.usage.folderCount} / 무제한`
      : `${billing.usage.folderCount} / ${billing.limits.maxFolders}`;

  const monthlyEquivalent = (BILLING_PRICING.proYearlyUsd / 12).toFixed(2);

  return (
    <section aria-label="구독 및 사용량" className="billing-section" id="billing">
      {checkoutSuccess && !bannerDismissed ? (
        <div
          aria-live="polite"
          className={`checkout-banner${syncState === "confirmed" ? " checkout-banner-success" : " checkout-banner-pending"}`}
          role="status"
        >
          <div className="checkout-banner-content">
            {syncState === "confirmed" ? (
              <>
                <strong>결제가 완료되어 Pro 플랜이 활성화되었습니다.</strong>
                <p className="muted text-xs mt-1">
                  무제한 아카이브·폴더, 5 GB 저장 용량, 브라우저 렌더링 캡처를 바로 이용할 수 있습니다.
                </p>
              </>
            ) : syncState === "polling" ? (
              <>
                <strong>결제가 접수되었습니다. 구독 상태를 확인하는 중입니다…</strong>
                <p className="muted text-xs mt-1">
                  결제 반영까지 몇 초 걸릴 수 있으며, 완료되면 화면이 자동으로 갱신됩니다.
                </p>
              </>
            ) : (
              <>
                <strong>결제가 접수되었지만 구독 반영이 지연되고 있습니다.</strong>
                <p className="muted text-xs mt-1">
                  잠시 후 아래 버튼으로 상태를 다시 확인하거나 페이지를 새로고침해 주세요.
                </p>
              </>
            )}
          </div>
          <div className="checkout-banner-actions">
            {syncState !== "confirmed" ? (
              <button
                className="btn btn-sm"
                disabled={checking}
                onClick={handleManualRefresh}
                type="button"
              >
                {checking ? "확인 중…" : "상태 다시 확인"}
              </button>
            ) : null}
            <button
              aria-label="알림 닫기"
              className="btn btn-ghost btn-sm"
              onClick={() => setBannerDismissed(true)}
              type="button"
            >
              닫기
            </button>
          </div>
        </div>
      ) : null}

      <div className="card" style={{ maxWidth: 720 }}>
        <div className="card-head billing-card-head">
          <span>구독 및 사용량</span>
          <div className="billing-badges">
            <span className={`badge${planInfo.plan === "pro" ? " badge-accent" : ""}`}>
              {planInfo.badgeLabel}
            </span>
            {planInfo.isCanceling ? (
              <span className="badge badge-danger">해지 예정</span>
            ) : null}
            {planInfo.isPastDue ? (
              <span className="badge badge-danger">결제 확인 필요</span>
            ) : null}
          </div>
        </div>

        <div className="card-body billing-body">
          <div className="billing-status">
            {planInfo.plan === "pro" ? (
              <>
                <p className="billing-status-title">
                  {planInfo.isManual
                    ? "관리자가 부여한 Pro 플랜을 이용 중입니다."
                    : planInfo.isCanceling
                      ? planInfo.periodEndFormatted
                        ? `${planInfo.periodEndFormatted}에 해지 예정입니다.`
                        : "구독이 해지 예정 상태입니다."
                      : "Pro 플랜을 이용 중입니다."}
                </p>
                <p className="muted text-xs mt-1">
                  {planInfo.isManual
                    ? planInfo.periodEndFormatted
                      ? `만료 예정일: ${planInfo.periodEndFormatted} (자동 갱신되지 않습니다.)`
                      : "만료일 없이 무제한 아카이브·폴더, 5 GB 저장 용량, 브라우저 렌더링 캡처를 이용할 수 있습니다."
                    : planInfo.isCanceling
                      ? "만료일까지 무제한 아카이브·폴더, 5 GB 저장 용량, 브라우저 렌더링 캡처를 계속 이용할 수 있습니다."
                      : planInfo.periodEndFormatted
                        ? `다음 갱신 예정일: ${planInfo.periodEndFormatted}`
                        : "무제한 아카이브·폴더, 5 GB 저장 용량, 브라우저 렌더링 캡처를 이용할 수 있습니다."}
                </p>
              </>
            ) : planInfo.isPastDue ? (
              <>
                <p className="billing-status-title">결제 확인이 필요합니다.</p>
                <p className="muted text-xs mt-1">
                  결제가 정상적으로 처리되지 않아 Free 플랜 한도가 적용 중입니다. 구독 관리에서 결제 수단을 업데이트해 주세요.
                </p>
              </>
            ) : (
              <>
                <p className="billing-status-title">Free 플랜을 이용 중입니다.</p>
                <p className="muted text-xs mt-1">
                  아카이브 30개, 저장 용량 200 MB, 폴더 3개까지 무료로 이용할 수 있습니다.
                </p>
              </>
            )}
          </div>

          <div className="billing-usage-grid">
            <UsageMeter label="아카이브" percent={archivePercent} valueText={archiveValueText} />
            <UsageMeter label="저장 용량" percent={storagePercent} valueText={storageValueText} />
            <UsageMeter label="폴더" percent={folderPercent} valueText={folderValueText} />
          </div>

          {planInfo.hasPortalAccess ? (
            <div className="billing-portal-row">
              <a className={`btn${planInfo.isPastDue ? " btn-primary" : ""}`} href={PORTAL_HREF}>
                {planInfo.isManual ? "이전 결제 내역 관리" : "구독 관리 (결제 수단·영수증·해지)"}
              </a>
            </div>
          ) : null}

          {planInfo.plan === "free" ? (
            <div className="billing-upgrade-box">
              <div className="billing-upgrade-head">
                <div>
                  <p className="billing-upgrade-title">Pro 플랜으로 업그레이드</p>
                  <p className="dim text-xs mt-1">
                    무제한 아카이브·폴더, 5 GB 저장 용량, 브라우저 렌더링 캡처를 잠금 해제합니다.
                  </p>
                </div>
                <div aria-label="결제 주기 선택" className="seg billing-interval-seg" role="group">
                  <button
                    aria-pressed={interval === "month"}
                    className={interval === "month" ? "active" : ""}
                    onClick={() => setInterval("month")}
                    type="button"
                  >
                    월간
                  </button>
                  <button
                    aria-pressed={interval === "year"}
                    className={interval === "year" ? "active" : ""}
                    onClick={() => setInterval("year")}
                    type="button"
                  >
                    연간 <span className="billing-discount-tag">~20% 할인</span>
                  </button>
                </div>
              </div>

              <div className="billing-upgrade-foot">
                <div className="billing-price">
                  <span className="billing-price-amount mono nums">
                    ${interval === "month" ? BILLING_PRICING.proMonthlyUsd : BILLING_PRICING.proYearlyUsd}
                  </span>
                  <span className="muted text-xs">
                    {interval === "month" ? "/ 월" : `/ 년 (월 $${monthlyEquivalent})`}
                  </span>
                </div>
                <a className="btn btn-primary" href={checkoutHref(interval)}>
                  {interval === "month" ? "월간 Pro 업그레이드" : "연간 Pro 업그레이드"}
                </a>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
