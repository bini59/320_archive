import { expect, test } from "@playwright/test";

const BASE_URL = "http://127.0.0.1:3100";

test("SSO admin manages users, manual Pro subscriptions, archive tags, and deletion while members are blocked", async ({ page }) => {
  const run = `run${Date.now()}`;
  const memberId = `e2e-member-${run}`;
  const folderName = `Admin ${run}`;

  // Sign in as a regular member first
  await page.context().addCookies([{ name: "sid", value: memberId, url: BASE_URL }]);

  await page.goto("/library");
  await page.getByLabel(/New folder name/).fill(folderName);
  await page.getByRole("button", { name: "Create folder" }).click();
  await expect(page.locator("a.library-folder-card", { hasText: folderName })).toBeVisible();

  await page.goto("/app");
  await page.getByLabel(/Folder/).selectOption({ label: folderName });
  await page.getByLabel("Visibility").selectOption("public");
  await page.getByLabel(/URL/i).fill(`http://saved.fixture.test:3101/success?${run}`);
  await page.getByLabel(/Tags/).fill(`Old${run}, Keep${run}`);
  await page.getByRole("button", { name: /Add Archive|아카이브 추가/ }).click();
  await expect(page).toHaveURL(/\/archives\/[0-9a-f-]{36}$/);
  const detailUrl = page.url();

  // Regular member sees no archive admin controls and cannot access /admin or /api/admin/users
  await expect(page.getByText("Fixture saved title").first()).toBeVisible();
  await expect(page.getByText("태그 편집")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "아카이브 삭제" })).toHaveCount(0);

  const memberAdminPageRes = await page.goto("/admin");
  expect(memberAdminPageRes?.status()).toBe(404);
  const memberAdminApiRes = await page.request.get("/api/admin/users");
  expect(memberAdminApiRes.status()).toBe(403);

  // Switch to SSO admin identity
  await page.context().addCookies([{ name: "sid", value: "e2e-admin", url: BASE_URL }]);

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "사용자 및 구독 관리" })).toBeVisible();

  // Search for member and grant manual Pro, then revoke
  await page.getByLabel("사용자 검색").fill(memberId);
  await page.getByRole("button", { name: "검색" }).click();
  const memberRow = page.locator("tbody tr", { hasText: memberId });
  await expect(memberRow).toBeVisible();

  await memberRow.getByRole("button", { name: "Pro 부여" }).click();
  await expect(page.getByRole("dialog", { name: "수동 Pro 구독 설정" })).toBeVisible();
  await page.getByRole("button", { name: "저장" }).click();
  await expect(memberRow.locator(".badge", { hasText: /^Pro$/ })).toBeVisible();
  await expect(memberRow.getByText("수동", { exact: true })).toBeVisible();
  await expect(memberRow.getByText("무기한", { exact: true })).toBeVisible();

  // Verify manual Pro user's /settings shows manual status without broken Polar portal link
  await page.context().addCookies([{ name: "sid", value: memberId, url: BASE_URL }]);
  await page.goto("/settings");
  const billingRegion = page.getByRole("region", { name: "구독 및 사용량" });
  await expect(billingRegion.locator(".badge", { hasText: "Pro · 수동" })).toBeVisible();
  await expect(billingRegion.getByText("관리자가 부여한 Pro 플랜을 이용 중입니다.")).toBeVisible();
  await expect(billingRegion.getByText(/만료일 없이/)).toBeVisible();
  await expect(billingRegion.getByRole("link", { name: /구독 관리|이전 결제 내역 관리/ })).toHaveCount(0);

  // Switch back to admin, set an expiration date, verify /settings shows expiry (not renewal), then revoke
  await page.context().addCookies([{ name: "sid", value: "e2e-admin", url: BASE_URL }]);
  await page.goto("/admin");
  await page.getByLabel("사용자 검색").fill(memberId);
  await page.getByRole("button", { name: "검색" }).click();
  await expect(memberRow).toBeVisible();

  await memberRow.getByRole("button", { name: "만료일 변경" }).click();
  const editDialog = page.getByRole("dialog", { name: "수동 Pro 구독 설정" });
  await expect(editDialog).toBeVisible();
  await editDialog.getByRole("radio", { name: "만료일 지정" }).check();
  await editDialog.getByLabel(/만료일 \(KST 기준/).fill("2028-01-15");
  await editDialog.getByRole("button", { name: "저장" }).click();
  await expect(memberRow.getByText("2028년 1월 15일")).toBeVisible();

  await page.context().addCookies([{ name: "sid", value: memberId, url: BASE_URL }]);
  await page.goto("/settings");
  await expect(billingRegion.getByText(/만료 예정일: 2028년 1월 15일/)).toBeVisible();
  await expect(billingRegion.getByText(/다음 갱신 예정일/)).toHaveCount(0);
  await expect(billingRegion.getByRole("link", { name: /구독 관리|이전 결제 내역 관리/ })).toHaveCount(0);

  await page.context().addCookies([{ name: "sid", value: "e2e-admin", url: BASE_URL }]);
  await page.goto("/admin");
  await page.getByLabel("사용자 검색").fill(memberId);
  await page.getByRole("button", { name: "검색" }).click();
  await expect(memberRow).toBeVisible();

  await memberRow.getByRole("button", { name: "구독 해제" }).click();
  const revokeDialog = page.getByRole("dialog", { name: "수동 Pro 구독 해제 확인" });
  await expect(revokeDialog).toBeVisible();
  await revokeDialog.getByRole("button", { name: "구독 해제" }).click();
  await expect(memberRow.locator(".badge", { hasText: /^Free$/ })).toBeVisible();

  // Admin edits tags and deletes archive
  await page.goto(detailUrl);
  const tags = page.getByLabel("태그 편집");
  await expect(tags).toHaveValue(`Keep${run}, Old${run}`);
  await tags.fill("bad#tag");
  await page.getByRole("button", { name: "태그 저장" }).click();
  await expect(page.getByText("태그 형식이 올바르지 않습니다.")).toBeVisible();

  await tags.fill(`Keep${run}, New ${run}`);
  await page.getByRole("button", { name: "태그 저장" }).click();
  await expect(page.getByText("태그를 저장했습니다.")).toBeVisible();
  await expect(page.locator("aside .chip", { hasText: `#New ${run}` })).toBeVisible();
  await expect(page.locator("aside .chip", { hasText: `#Old${run}` })).toHaveCount(0);

  await page.goto(`/archives?tag=new-${run}`);
  await expect(page.locator(".public-archive-card")).toHaveCount(1);
  await page.goto(`/archives?tag=old${run}`);
  await expect(page.locator(".public-archive-card")).toHaveCount(0);

  await page.goto(detailUrl);
  await page.getByRole("button", { name: "아카이브 삭제" }).click();
  await expect(page.getByText("영구 삭제됩니다")).toBeVisible();
  await page.getByRole("button", { name: "영구 삭제" }).click();
  await expect(page).toHaveURL(/\/archives\?deleted=1$/);
  await expect(page.getByText("Archive deleted.")).toBeVisible();

  await page.goto(`/archives?tag=keep${run}`);
  await expect(page.locator(".public-archive-card")).toHaveCount(0);
  await page.goto(detailUrl);
  await expect(page.getByText("아카이브를 찾을 수 없습니다")).toBeVisible();
  await expect(page.getByText("Fixture saved title")).toHaveCount(0);
});
