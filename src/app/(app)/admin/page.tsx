import { connection } from "next/server";
import { requireAdminPage } from "@/lib/admin";
import { listAdminUsers } from "@/lib/admin-users";
import { AdminUsersDashboard } from "./admin-users-dashboard";

export const metadata = {
  title: "사용자 관리",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  await connection();
  await requireAdminPage("/admin");
  const initialData = listAdminUsers({ page: 1 });

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>사용자 및 구독 관리</h1>
          <p>등록된 사용자의 보관량과 구독 상태를 조회하고 수동 Pro 플랜을 부여하거나 해제할 수 있습니다.</p>
        </div>
      </div>
      <AdminUsersDashboard initialData={initialData} />
    </div>
  );
}
