import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { assignableRoles, canManage } from "@/lib/permissions";
import { PageHeader } from "@/components/admin/ui";
import { TeamManager } from "@/components/admin/team-manager";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  const me = await requirePage("team");
  const staff = await db.user.findMany({
    where: { role: { in: ["SUPERADMIN", "ADMIN", "EMPLOYEE"] } },
    orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
    select: { id: true, name: true, email: true, role: true, isActive: true, lastLoginAt: true, createdAt: true },
  });
  return (
    <>
      <PageHeader title="Team" description="Staff who can sign in to this panel. Super admins can't be edited here, and only super admins can manage admins." />
      <TeamManager
        meId={me.id}
        roles={assignableRoles(me.role)}
        staff={staff.map((u) => ({ ...u, lastLoginAt: u.lastLoginAt?.toISOString() ?? null, createdAt: u.createdAt.toISOString(), manageable: canManage(me, u) }))}
      />
    </>
  );
}
