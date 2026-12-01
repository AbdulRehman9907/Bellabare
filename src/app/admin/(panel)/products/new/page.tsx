import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { ProductForm } from "@/components/admin/product-form";

export const metadata = { title: "New product" };

export default async function NewProductPage() {
  const me = await requirePage("products");
  const categories = await db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } });
  return (
    <ProductForm
      categories={categories}
      showCost={can(me.role, "finance.view")}
      initial={{
        name: "",
        slug: "",
        description: "",
        details: "",
        price: "",
        compareAt: "",
        sku: "",
        stock: 0, costPrice: "",
        sizes: "",
        colors: [],
        images: [],
        featured: false,
        active: true,
        categoryId: "",
      }}
    />
  );
}
