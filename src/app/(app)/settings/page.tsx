import { Suspense } from "react";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { requireAuthenticatedSession } from "@/lib/auth";
import { getArchiveService } from "@/lib/archive/service";
import { toClientBillingState } from "@/lib/billing/presentation";
import { SkeletonBlock } from "@/app/skeletons";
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

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string; checkout_id?: string }>;
}) {
  const t = await getTranslations("settings");

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t("title")}</h1>
          <p>{t("subtitle")}</p>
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
