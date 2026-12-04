import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getStorefront } from "@/lib/settings";
import { PageHeader } from "@/components/admin/ui";
import { StorefrontForm } from "@/components/admin/storefront-form";

export const metadata = { title: "Homepage" };

export default async function StorefrontPage() {
  const me = await requirePage("storefront");
  const [sf, products] = await Promise.all([
    getStorefront(),
    db.product.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, price: true } }),
  ]);
  return (
    <>
      <PageHeader title="Homepage & essentials" description="Edit the promo bar, hero, banners, deal of the day and trust strip. Changes go live immediately." />
      <StorefrontForm sf={sf} products={products} canDeal={can(me.role, "storefront.deal")} />
    </>
  );
}
