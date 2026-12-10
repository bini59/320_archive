import { Suspense } from "react";
import { connection } from "next/server";
import { requireAuthenticatedSession } from "@/lib/auth";
import { getArchiveService } from "@/lib/archive/service";
import { toClientBillingState } from "@/lib/billing/presentation";
import { SkeletonBlock } from "../skeletons";
import { BillingDashboard } from "./billing-dashboard";
import { SettingsPreferences } from "./settings-preferences";

async function BillingSection({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string; checkout_id?: string }>;
}) {
  await connection();
  const [identity, resolvedParams] = await Promise.all([
    requireAuthenticatedSession("/settings"),
    searchParams,
  ]);
  const entitlement = getArchiveService().getUserEntitlement(identity.userId);
  const checkoutSuccess = resolvedParams.checkout === "success";

  return (
    <BillingDashboard
      checkoutSuccess={checkoutSuccess}
      initial={toClientBillingState(entitlement)}
    />
  );
}

function BillingSkeleton() {
  return (
    <div aria-busy="true" aria-label="구독 및 사용량" className="card" style={{ maxWidth: 720 }}>
      <p className="sr-only" role="status">구독 및 사용량 정보를 불러오는 중입니다.</p>
      <div className="card-head">
        <SkeletonBlock className="skeleton-label" />
      </div>
      <div className="card-body">
        <SkeletonBlock className="skeleton-text" />
        <SkeletonBlock className="skeleton-text skeleton-text-short" />
      </div>
    </div>
  );
}

export default function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string; checkout_id?: string }>;
}) {
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>사이트 환경설정</h1>
          <p>구독·사용량과 이 브라우저의 표시 방식, 기본 열람 화면을 관리합니다.</p>
        </div>
      </div>

      <Suspense fallback={<BillingSkeleton />}>
        <BillingSection searchParams={searchParams} />
      </Suspense>

      <div className="settings-preferences-group">
        <SettingsPreferences />
      </div>
    </div>
  );
}
