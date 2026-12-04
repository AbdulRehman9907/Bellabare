import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { can, EMPLOYEE_MAX } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/ui";
import { CouponManager } from "@/components/admin/coupon-manager";

export const metadata = { title: "Coupons" };

export default async function CouponsPage() {
  const me = await requirePage("coupons");
  const [coupons, settings, usage] = await Promise.all([
    db.coupon.findMany({ orderBy: { createdAt: "desc" } }),
    getSettings(),
    db.order.groupBy({ by: ["couponCode"], where: { couponCode: { not: "" }, status: { not: "CANCELLED" } }, _sum: { discount: true }, _count: true }),
  ]);
  return (
    <>
      <PageHeader title="Coupons & deals" description="Discount codes with limits per customer and in total. Totals are always re-checked at checkout." />
      <CouponManager
        currency={settings.currency}
        cap={can(me.role, "orders.refund") ? null : EMPLOYEE_MAX}
        coupons={coupons.map((c) => {
          const u = usage.find((x) => x.couponCode === c.code);
          return {
            ...c,
            startsAt: c.startsAt?.toISOString().slice(0, 16) ?? "",
            endsAt: c.endsAt?.toISOString().slice(0, 16) ?? "",
            expired: !!c.endsAt && c.endsAt < new Date(),
            orders: u?._count ?? 0,
            discounted: u?._sum.discount ?? 0,
          };
        })}
      />
    </>
  );
}
