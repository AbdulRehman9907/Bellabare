import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Sidebar } from "@/components/admin/sidebar";
import { ConfirmHost } from "@/components/admin/confirm";
import { ToastProvider } from "@/components/toast";

export const dynamic = "force-dynamic";
export const metadata = { title: { default: "Admin", template: "%s | Bellabare admin" }, robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  const [orders, support] = await Promise.all([
    db.order.count({ where: { status: "PENDING" } }),
    can(user.role, "support") ? db.supportMessage.count({ where: { status: "OPEN" } }) : 0,
  ]);
  return (
    <ToastProvider>
      <div className="admin min-h-screen bg-paper">
        <Sidebar name={user.name} email={user.email} role={user.role} counts={{ orders, support }} />
        <div className="lg:pl-60">
          <div className="mx-auto max-w-[1280px] px-4 pb-28 pt-6 md:px-10 md:pt-10 lg:pb-10">{children}</div>
        </div>
      </div>
      <ConfirmHost />
    </ToastProvider>
  );
}
