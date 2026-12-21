import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { AdminLayoutShell } from "@/components/admin/AdminLayoutShell";
import { getAdminRoleFromCookies } from "@/lib/adminSession";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();
  const initialSessionRole = getAdminRoleFromCookies((name) => cookieStore.get(name));

  return (
    <AdminLayoutShell initialSessionRole={initialSessionRole}>
      {children}
    </AdminLayoutShell>
  );
}
