import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { assignableRoles, canManage } from "@/lib/permissions";
import { PageHeader } from "@/components/admin/ui";
import { TeamManager } from "@/components/admin/team-manager";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  const me = await requirePage("team");
  const owner = me.role === "SUPERADMIN";
  const [staff, partners] = await Promise.all([
    db.user.findMany({
      where: { role: { in: ["SUPERADMIN", "ADMIN", "EMPLOYEE"] } },
      orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
      select: { id: true, name: true, email: true, role: true, isActive: true, lastLoginAt: true, createdAt: true, invitedAt: true, frozenAt: true, createdById: true },
    }),
    owner ? db.partner.findMany({ where: { leftAt: null, userId: null }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } }) : [],
  ]);
  return (
    <>
      <PageHeader title="Team" description="Staff who can sign in to this panel. Super admins can't be edited here, and only super admins can manage admins or invite another super admin." />
      <TeamManager
        meId={me.id}
        roles={assignableRoles(me.role)}
        partners={partners}
        staff={staff.map(({ invitedAt, frozenAt, createdById, ...u }) => ({
          ...u,
          lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
          createdAt: u.createdAt.toISOString(),
          manageable: canManage(me, u),
          invited: !!invitedAt,
          frozen: !!frozenAt,
          canCancel: owner && !!invitedAt && createdById === me.id,
          canFreeze: owner && u.role === "SUPERADMIN" && !invitedAt && !frozenAt && u.id !== me.id,
        }))}
      />
    </>
  );
}
