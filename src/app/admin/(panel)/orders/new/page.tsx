import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { productImages, productSizes, productColors } from "@/lib/utils";
import { ManualOrderForm } from "@/components/admin/manual-order";

export const metadata = { title: "New order" };

export default async function NewOrderPage() {
  await requirePage("orders");
  const [products, settings] = await Promise.all([
    db.product.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, price: true, stock: true, images: true, sizes: true, colors: true } }),
    getSettings(),
  ]);
  return (
    <ManualOrderForm
      settings={{ currency: settings.currency, shippingFee: settings.shippingFee, freeShippingOver: settings.freeShippingOver }}
      products={products.map((p) => ({ id: p.id, name: p.name, price: p.price, stock: p.stock, image: productImages(p.images)[0] ?? "", sizes: productSizes(p.sizes), colors: productColors(p.colors).map((c) => c.name) }))}
    />
  );
}
