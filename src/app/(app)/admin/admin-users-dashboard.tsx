"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AdminPlanFilter,
  AdminUserListResult,
  AdminUserSummary,
} from "@/lib/admin-users";
import type { SubscriptionSource, SubscriptionStatus } from "@/lib/billing/plans";
import { formatBillingDate, formatStorageBytes } from "@/lib/billing/presentation";
import { SearchIcon } from "@/app/icons";

const PLAN_FILTER_OPTIONS: { value: AdminPlanFilter; label: string }[] = [
  { value: "all", label: "전체" },
  { value: "pro", label: "Pro" },
  { value: "free", label: "Free" },
];

const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  active: "활성",
  trialing: "체험",
  past_due: "결제 지연",
  canceled: "취소 예정",
  revoked: "해제됨",
  incomplete: "미완료",
  none: "없음",
};

const SUBSCRIPTION_SOURCE_LABELS: Record<SubscriptionSource, string> = {
  polar: "Polar",
  manual: "수동",
  none: "없음",
};

function formatKstDateInput(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Seoul",
  }).format(date);
}

function defaultDateInputValue(iso: string | null): string {
  if (iso) {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.valueOf())) {
      return formatKstDateInput(parsed);
    }
  }
  const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  return formatKstDateInput(nextMonth);
}

function todayDateMin(): string {
  return formatKstDateInput(new Date());
}

function formatSubscriptionStatus(user: AdminUserSummary): string {
  if (user.effectivePlan === "free" && (user.subscriptionStatus === "active" || user.subscriptionStatus === "trialing")) {
    return "만료됨";
  }
  return SUBSCRIPTION_STATUS_LABELS[user.subscriptionStatus];
}

function formatExpiry(user: AdminUserSummary): string {
  if (user.effectivePlan === "pro" && !user.currentPeriodEnd) {
    return "무기한";
  }
  return formatBillingDate(user.currentPeriodEnd) ?? "-";
}

export function AdminUsersDashboard({ initialData }: { initialData: AdminUserListResult }) {
  const [data, setData] = useState<AdminUserListResult>(initialData);
  const [searchInput, setSearchInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [planFilter, setPlanFilter] = useState<AdminPlanFilter>("all");
  const [page, setPage] = useState(initialData.page);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Grant / edit modal state
  const [editingUser, setEditingUser] = useState<AdminUserSummary | null>(null);
  const [expiryMode, setExpiryMode] = useState<"unlimited" | "date">("unlimited");
  const [expiryDate, setExpiryDate] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Revoke confirm modal state
  const [revokingUser, setRevokingUser] = useState<AdminUserSummary | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const requestIdRef = useRef(0);

  const fetchUsers = useCallback(
    async (params: { q: string; plan: AdminPlanFilter; page: number }) => {
      const reqId = ++requestIdRef.current;
      setLoading(true);
      setError(null);
      try {
        const query = new URLSearchParams();
        if (params.q.trim()) query.set("q", params.q.trim());
        query.set("plan", params.plan);
        query.set("page", String(params.page));
        query.set("pageSize", String(data.pageSize));

        const response = await fetch(`/api/admin/users?${query.toString()}`, {
          cache: "no-store",
        });
        const payload = await response.json().catch(() => null);
        if (reqId !== requestIdRef.current) return;
        if (!response.ok) {
          setError(payload?.error ?? "사용자 목록을 불러오지 못했습니다.");
          return;
        }
        setData(payload as AdminUserListResult);
        setPage((payload as AdminUserListResult).page);
      } catch {
        if (reqId !== requestIdRef.current) return;
        setError("네트워크 오류로 사용자 목록을 불러오지 못했습니다.");
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [data.pageSize],
  );

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextQ = searchInput.trim();
    setAppliedQuery(nextQ);
    setPage(1);
    void fetchUsers({ q: nextQ, plan: planFilter, page: 1 });
  }

  function handleSearchReset() {
    setSearchInput("");
    setAppliedQuery("");
    setPage(1);
    void fetchUsers({ q: "", plan: planFilter, page: 1 });
  }

  function handlePlanChange(nextPlan: AdminPlanFilter) {
    if (nextPlan === planFilter) return;
    setPlanFilter(nextPlan);
    setPage(1);
    void fetchUsers({ q: appliedQuery, plan: nextPlan, page: 1 });
  }

  function handlePageChange(nextPage: number) {
    if (nextPage < 1 || nextPage > data.pageCount || nextPage === page) return;
    setPage(nextPage);
    void fetchUsers({ q: appliedQuery, plan: planFilter, page: nextPage });
  }

  function openGrantModal(user: AdminUserSummary) {
    setEditingUser(user);
    setModalError(null);
    if (user.effectivePlan === "pro" && user.currentPeriodEnd) {
      setExpiryMode("date");
      setExpiryDate(defaultDateInputValue(user.currentPeriodEnd));
    } else {
      setExpiryMode("unlimited");
      setExpiryDate(defaultDateInputValue(null));
    }
  }

  function closeGrantModal() {
    if (submitting) return;
    setEditingUser(null);
    setModalError(null);
  }

  function openRevokeModal(user: AdminUserSummary) {
    setRevokingUser(user);
    setRevokeError(null);
  }

  function closeRevokeModal() {
    if (submitting) return;
    setRevokingUser(null);
    setRevokeError(null);
  }

  useEffect(() => {
    if (!editingUser && !revokingUser) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (editingUser && !submitting) {
          setEditingUser(null);
          setModalError(null);
        } else if (revokingUser && !submitting) {
          setRevokingUser(null);
          setRevokeError(null);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingUser, revokingUser, submitting]);

  async function handleGrantSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingUser) return;

    const expiresAt = expiryMode === "unlimited" ? null : expiryDate.trim();
    if (expiryMode === "date" && !expiresAt) {
      setModalError("만료일을 선택해 주세요.");
      return;
    }

    setSubmitting(true);
    setModalError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(editingUser.userId)}/subscription`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "pro", expiresAt }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setModalError(payload?.error ?? "수동 Pro 구독을 저장하지 못했습니다.");
        return;
      }
      const targetLabel = editingUser.email ?? editingUser.name ?? editingUser.userId;
      setEditingUser(null);
      setNotice(
        expiresAt
          ? `${targetLabel} 사용자에게 Pro 구독(만료일: ${expiresAt})을 적용했습니다.`
          : `${targetLabel} 사용자에게 무기한 Pro 구독을 적용했습니다.`,
      );
      await fetchUsers({ q: appliedQuery, plan: planFilter, page });
    } catch {
      setModalError("네트워크 오류로 요청을 처리하지 못했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevokeConfirm() {
    if (!revokingUser) return;
    setSubmitting(true);
    setRevokeError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(revokingUser.userId)}/subscription`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setRevokeError(payload?.error ?? "수동 Pro 구독을 해제하지 못했습니다.");
        return;
      }
      const targetLabel = revokingUser.email ?? revokingUser.name ?? revokingUser.userId;
      setRevokingUser(null);
      setNotice(`${targetLabel} 사용자의 수동 Pro 구독을 해제했습니다.`);
      await fetchUsers({ q: appliedQuery, plan: planFilter, page });
    } catch {
      setRevokeError("네트워크 오류로 요청을 처리하지 못했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="admin-dashboard">
      <div className="toolbar admin-toolbar">
        <form className="admin-search-form" onSubmit={handleSearchSubmit}>
          <div className="search">
            <SearchIcon size={14} />
            <input
              aria-label="사용자 검색"
              className="input"
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="이메일, 이름 또는 사용자 ID 검색"
              type="search"
              value={searchInput}
            />
          </div>
          <button className="btn" disabled={loading} type="submit">
            검색
          </button>
          {appliedQuery ? (
            <button className="btn btn-ghost" disabled={loading} onClick={handleSearchReset} type="button">
              초기화
            </button>
          ) : null}
        </form>

        <div aria-label="플랜 필터" className="seg" role="group">
          {PLAN_FILTER_OPTIONS.map((option) => (
            <button
              aria-pressed={planFilter === option.value}
              className={planFilter === option.value ? "active" : undefined}
              disabled={loading}
              key={option.value}
              onClick={() => handlePlanChange(option.value)}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {notice ? (
        <div className="notice admin-feedback" role="status">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="error admin-feedback" role="alert">
          {error}
        </div>
      ) : null}

      <div className="card">
        <div className="card-head admin-card-head">
          <span>
            전체 <strong className="nums">{data.total}</strong>명
            {appliedQuery ? <span className="muted"> · 검색: &ldquo;{appliedQuery}&rdquo;</span> : null}
          </span>
          {loading ? <span className="dim text-xs">불러오는 중...</span> : null}
        </div>

        {data.items.length === 0 ? (
          <div className="empty">
            <strong>조건에 맞는 사용자가 없습니다.</strong>
            <p>검색어 또는 플랜 필터를 변경해 보세요.</p>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">사용자</th>
                  <th scope="col">아카이브</th>
                  <th scope="col">사용 용량</th>
                  <th scope="col">유효 플랜</th>
                  <th scope="col">상태</th>
                  <th scope="col">구독 출처</th>
                  <th scope="col">만료일</th>
                  <th scope="col">가입일</th>
                  <th scope="col">관리</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((user) => {
                  const isManualPro = user.canManageManualSubscription && user.effectivePlan === "pro";
                  return (
                    <tr key={user.userId}>
                      <td>
                        <div className="admin-user-cell">
                          <span className="admin-user-primary">{user.email ?? user.name ?? user.userId}</span>
                          {user.name && user.email ? (
                            <span className="admin-user-secondary muted">{user.name}</span>
                          ) : null}
                          <span className="admin-user-id mono dim">{user.userId}</span>
                        </div>
                      </td>
                      <td className="nums">
                        <div>{user.archiveCount}</div>
                        <div className="dim text-xs">폴더 {user.folderCount}</div>
                      </td>
                      <td className="mono nums">{formatStorageBytes(user.storedBytes)}</td>
                      <td>
                        <span className={`badge${user.effectivePlan === "pro" ? " badge-accent" : ""}`}>
                          {user.effectivePlan === "pro" ? "Pro" : "Free"}
                        </span>
                      </td>
                      <td>
                        <span className={`badge${user.subscriptionStatus === "past_due" ? " badge-danger" : ""}`}>
                          {formatSubscriptionStatus(user)}
                        </span>
                      </td>
                      <td>{SUBSCRIPTION_SOURCE_LABELS[user.subscriptionSource]}</td>
                      <td className="nums">{formatExpiry(user)}</td>
                      <td className="nums">{formatBillingDate(user.createdAt) ?? "-"}</td>
                      <td>
                        {user.canManageManualSubscription ? (
                          <div className="admin-row-actions">
                            <button
                              className="btn btn-sm"
                              onClick={() => openGrantModal(user)}
                              type="button"
                            >
                              {isManualPro ? "만료일 변경" : "Pro 부여"}
                            </button>
                            {isManualPro ? (
                              <button
                                className="btn btn-sm btn-danger"
                                onClick={() => openRevokeModal(user)}
                                type="button"
                              >
                                구독 해제
                              </button>
                            ) : null}
                          </div>
                        ) : (
                          <div className="admin-row-actions">
                            <button
                              className="btn btn-sm"
                              disabled
                              title="Polar 유료 구독은 수동으로 변경할 수 없습니다."
                              type="button"
                            >
                              Polar 결제 구독
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data.pageCount > 1 ? (
        <div className="chips public-archives-pagination">
          <button
            className="btn btn-sm"
            disabled={loading || page <= 1}
            onClick={() => handlePageChange(page - 1)}
            type="button"
          >
            이전
          </button>
          <span className="muted mono nums text-xs">
            {page} / {data.pageCount}
          </span>
          <button
            className="btn btn-sm"
            disabled={loading || page >= data.pageCount}
            onClick={() => handlePageChange(page + 1)}
            type="button"
          >
            다음
          </button>
        </div>
      ) : null}

      {editingUser ? (
        <div
          aria-label="수동 Pro 구독 설정"
          aria-modal="true"
          className="folder-modal-backdrop"
          onClick={closeGrantModal}
          role="dialog"
        >
          <form
            className="folder-modal"
            onClick={(event) => event.stopPropagation()}
            onSubmit={handleGrantSubmit}
          >
            <div className="folder-modal-head">
              <div>
                <p className="section-label">수동 구독 관리</p>
                <h2>{editingUser.effectivePlan === "pro" ? "Pro 만료일 변경" : "수동 Pro 부여"}</h2>
              </div>
              <button
                aria-label="닫기"
                className="btn btn-ghost btn-sm"
                disabled={submitting}
                onClick={closeGrantModal}
                type="button"
              >
                닫기
              </button>
            </div>

            <div className="admin-modal-target">
              <div className="admin-user-primary">{editingUser.email ?? editingUser.name ?? editingUser.userId}</div>
              <div className="admin-user-id mono dim">{editingUser.userId}</div>
            </div>

            <div className="admin-expiry-options">
              <label className={`view-option${expiryMode === "unlimited" ? " view-option-active" : ""}`}>
                <input
                  checked={expiryMode === "unlimited"}
                  name="expiryMode"
                  onChange={() => setExpiryMode("unlimited")}
                  type="radio"
                  value="unlimited"
                />
                <span>무기한</span>
              </label>
              <label className={`view-option${expiryMode === "date" ? " view-option-active" : ""}`}>
                <input
                  checked={expiryMode === "date"}
                  name="expiryMode"
                  onChange={() => setExpiryMode("date")}
                  type="radio"
                  value="date"
                />
                <span>만료일 지정</span>
              </label>
            </div>

            {expiryMode === "date" ? (
              <label className="field" htmlFor="manual-pro-expires-at">
                <span className="field-label">만료일 (KST 기준 해당 날짜 종료 시점까지 유효)</span>
                <input
                  className="input"
                  id="manual-pro-expires-at"
                  min={todayDateMin()}
                  name="expiresAt"
                  onChange={(event) => setExpiryDate(event.target.value)}
                  required
                  type="date"
                  value={expiryDate}
                />
              </label>
            ) : null}

            {modalError ? (
              <p className="folder-modal-error" role="alert">
                {modalError}
              </p>
            ) : null}

            <div className="folder-modal-actions">
              <button className="btn btn-ghost" disabled={submitting} onClick={closeGrantModal} type="button">
                취소
              </button>
              <button className="btn btn-primary" disabled={submitting} type="submit">
                {submitting ? "저장 중..." : "저장"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {revokingUser ? (
        <div
          aria-label="수동 Pro 구독 해제 확인"
          aria-modal="true"
          className="folder-modal-backdrop"
          onClick={closeRevokeModal}
          role="dialog"
        >
          <div className="folder-modal" onClick={(event) => event.stopPropagation()}>
            <div className="folder-modal-head">
              <div>
                <p className="section-label">수동 구독 관리</p>
                <h2>수동 Pro 구독 해제</h2>
              </div>
              <button
                aria-label="닫기"
                className="btn btn-ghost btn-sm"
                disabled={submitting}
                onClick={closeRevokeModal}
                type="button"
              >
                닫기
              </button>
            </div>

            <p className="muted text-sm">
              <strong>{revokingUser.email ?? revokingUser.name ?? revokingUser.userId}</strong> 사용자의 수동 Pro 구독을
              해제하고 Free 플랜으로 전환합니다.
            </p>

            {revokeError ? (
              <p className="folder-modal-error" role="alert">
                {revokeError}
              </p>
            ) : null}

            <div className="folder-modal-actions">
              <button className="btn btn-ghost" disabled={submitting} onClick={closeRevokeModal} type="button">
                취소
              </button>
              <button
                className="btn btn-danger"
                disabled={submitting}
                onClick={() => void handleRevokeConfirm()}
                type="button"
              >
                {submitting ? "해제 중..." : "구독 해제"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
