import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { productColors, productImages } from "@/lib/utils";
import { ProductForm } from "@/components/admin/product-form";

export const metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePage("products");
  const { id } = await params;
  const [product, categories] = await Promise.all([
    db.product.findUnique({ where: { id } }),
    db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
  ]);
  if (!product) notFound();
  const finance = can(me.role, "finance.view");

  return (
    <ProductForm
      categories={categories}
      showCost={finance}
      canPrice={can(me.role, "products.price")}
      canDelete={can(me.role, "products.delete")}
      initial={{
        id: product.id,
        name: product.name,
        slug: product.slug,
        description: product.description,
        details: product.details,
        price: product.price,
        compareAt: product.compareAt ?? "",
        sku: product.sku,
        stock: product.stock,
        // Left out, not just hidden: anything passed here can be read in the page's source
        ...(finance ? { costPrice: product.costPrice } : {}),
        sizes: product.sizes,
        colors: productColors(product.colors),
        images: productImages(product.images),
        featured: product.featured,
        active: product.active,
        categoryId: product.categoryId,
      }}
    />
  );
}
