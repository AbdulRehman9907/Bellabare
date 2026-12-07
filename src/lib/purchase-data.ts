import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";

type Db = typeof db | Prisma.TransactionClient;

/** Choices the purchase and payment forms need: products, categories, accounts, current partners and saved suppliers. */
export async function purchasePickers() {
  const [products, categories, accounts, partners, suppliers] = await Promise.all([
    db.product.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, stock: true, category: { select: { name: true } } } }),
    db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    db.account.findMany({ orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }], select: { id: true, name: true, balance: true } }),
    db.partner.findMany({ where: { leftAt: null }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } }),
    db.supplier.findMany({ orderBy: { name: "asc" }, select: { name: true, phone: true } }),
  ]);
  return { products: products.map((p) => ({ id: p.id, name: p.name, stock: p.stock, category: p.category.name })), categories, accounts, partners, suppliers };
}

/** What all products on the shelf cost you. */
export async function stockValue(client: Db = db) {
  const rows = await client.product.findMany({ where: { stock: { gt: 0 } }, select: { stock: true, costPrice: true } });
  return rows.reduce((sum, r) => sum + r.stock * r.costPrice, 0);
}

/** What's still owed to suppliers across every bill. */
export async function supplierOwed(client: Db = db) {
  const [bills, paid] = await Promise.all([client.purchase.aggregate({ _sum: { total: true } }), client.supplierPayment.aggregate({ _sum: { amount: true } })]);
  return (bills._sum.total ?? 0) - (paid._sum.amount ?? 0);
}
