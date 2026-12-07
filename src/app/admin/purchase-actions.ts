"use server";

// Supplier bills: buying stock, receiving it (now or when the parcel arrives) and paying the supplier in parts.
// Every change to stock or money happens inside one transaction, with the bill row locked, so two clicks can't double up.

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { alertMoneyDeleted } from "@/lib/money-alert";
import { billTotal, canUndoReceived, owedOn, weightedCost } from "@/lib/inventory";
import { cut, readDate, tidy } from "@/lib/input";
import { formatPrice, slugify } from "@/lib/utils";
import type { FinState } from "./finance-actions";

type Tx = Prisma.TransactionClient;
type Line = { productId: string | null; name: string; categoryId: string; price: number; quantity: number; unitCost: number };

const MAX = 100_000_000;
const s = (f: FormData, k: string, max = 200) => cut(tidy(f.get(k)).trim(), max);
const whole = (v: unknown, min: number, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

class Stop extends Error {}

const refresh = () => ["/admin/purchases", "/admin/products", "/admin/ledger", "/admin/partners", "/admin"].forEach((p) => revalidatePath(p, p === "/admin/purchases" ? "layout" : "page"));

/** Locks the bill until the transaction ends, so two saves on the same bill wait for each other. */
const lockBill = (tx: Tx, id: string) => tx.$executeRaw`SELECT id FROM "Purchase" WHERE id = ${id} FOR UPDATE`;

function readLines(raw: string): Line[] | string {
  let rows: unknown;
  try {
    rows = JSON.parse(raw || "[]");
  } catch {
    return "Something went wrong reading the items. Please try again.";
  }
  if (!Array.isArray(rows) || rows.length === 0) return "Add at least one suit to the bill.";
  if (rows.length > 50) return "A bill can have up to 50 lines.";
  const lines: Line[] = [];
  for (const r of rows as Record<string, unknown>[]) {
    const quantity = whole(r?.quantity, 1, 10_000);
    const unitCost = whole(r?.unitCost, 0, 10_000_000);
    if (quantity === null) return "Each line needs a quantity of at least 1.";
    if (unitCost === null) return "Each line needs a cost per suit.";
    const productId = typeof r.productId === "string" && r.productId ? cut(r.productId, 40) : null;
    if (productId) {
      lines.push({ productId, name: "", categoryId: "", price: 0, quantity, unitCost });
      continue;
    }
    const name = cut(tidy(r.name).replace(/\s+/g, " ").trim(), 120);
    const categoryId = cut(tidy(r.categoryId), 40);
    const price = whole(r.price, 1, MAX);
    if (!name) return "Give each new design a name.";
    if (!categoryId) return `Choose a category for “${name}”.`;
    if (price === null) return `Enter a selling price for “${name}”.`;
    lines.push({ productId: null, name, categoryId, price, quantity, unitCost });
  }
  return lines;
}

type PayFrom = { kind: "account"; id: string } | { kind: "partner"; id: string } | { kind: "none" };
function readPayFrom(v: string): PayFrom {
  if (v.startsWith("acc:")) return { kind: "account", id: v.slice(4, 44) };
  if (v.startsWith("partner:")) return { kind: "partner", id: v.slice(8, 48) };
  return { kind: "none" };
}

async function uniqueSlug(tx: Tx, name: string) {
  const base = slugify(name).slice(0, 70) || "suit";
  const taken = new Set((await tx.product.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((p) => p.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

async function payInTx(tx: Tx, o: { purchaseId: string; amount: number; from: PayFrom; date: Date; notes: string; supplierName: string }) {
  if (o.from.kind === "account") {
    const res = await tx.account.updateMany({ where: { id: o.from.id, balance: { gte: o.amount } }, data: { balance: { decrement: o.amount } } });
    if (res.count === 0) throw new Stop("That account doesn't have enough money for this payment.");
    return tx.supplierPayment.create({ data: { purchaseId: o.purchaseId, amount: o.amount, accountId: o.from.id, date: o.date, notes: o.notes } });
  }
  if (o.from.kind === "partner") {
    const partner = await tx.partner.findUnique({ where: { id: o.from.id }, select: { leftAt: true } });
    if (!partner || partner.leftAt) throw new Stop("Choose a current partner.");
    const inv = await tx.investment.create({ data: { partnerId: o.from.id, amount: o.amount, source: "Paid supplier", notes: o.supplierName.slice(0, 200), date: o.date } });
    return tx.supplierPayment.create({ data: { purchaseId: o.purchaseId, amount: o.amount, partnerId: o.from.id, investmentId: inv.id, date: o.date, notes: o.notes } });
  }
  return tx.supplierPayment.create({ data: { purchaseId: o.purchaseId, amount: o.amount, date: o.date, notes: o.notes } });
}

/** Puts a payment back: money returns to its account, or the partner's capital entry is removed. */
async function undoPayment(tx: Tx, p: { id: string; amount: number; accountId: string | null; investmentId: string | null }) {
  if (p.accountId) await tx.account.updateMany({ where: { id: p.accountId }, data: { balance: { increment: p.amount } } });
  await tx.supplierPayment.delete({ where: { id: p.id } });
  if (p.investmentId) await tx.investment.deleteMany({ where: { id: p.investmentId } });
}

/** Adds what arrived to stock, once. `qty` says how many of each line arrived. */
async function receiveInTx(tx: Tx, purchaseId: string, qty: (item: { id: string; quantity: number }) => number) {
  const res = await tx.purchase.updateMany({ where: { id: purchaseId, status: "ORDERED" }, data: { status: "RECEIVED", receivedAt: new Date() } });
  if (res.count === 0) throw new Stop("This bill has already been received.");
  const items = await tx.purchaseItem.findMany({ where: { purchaseId } });
  for (const item of items) {
    const got = Math.max(0, Math.min(item.quantity, qty(item)));
    await tx.purchaseItem.update({ where: { id: item.id }, data: { receivedQty: got } });
    if (!got || !item.productId) continue;
    const product = await tx.product.findUnique({ where: { id: item.productId }, select: { stock: true, costPrice: true } });
    if (!product) continue;
    await tx.product.update({
      where: { id: item.productId },
      data: { stock: { increment: got }, costPrice: weightedCost(product.stock, product.costPrice, got, item.unitCost) },
    });
  }
}

/** Products a bill created that never sold and hold no stock can go when the bill or line goes. */
async function dropUnusedNewProducts(tx: Tx, productIds: string[]) {
  if (!productIds.length) return;
  await tx.product.deleteMany({ where: { id: { in: productIds }, stock: 0, orderItems: { none: {} }, purchaseItems: { none: {} } } });
}

export async function savePurchase(_: FinState, f: FormData): Promise<FinState> {
  const actor = await requireStaff("ledger");
  const id = s(f, "id", 40);
  const supplierName = s(f, "supplier", 80).replace(/\s+/g, " ");
  if (!supplierName) return { error: "Enter the supplier's name." };
  const supplierPhone = s(f, "supplierPhone", 30);
  const date = readDate(s(f, "date"));
  if (date === undefined) return { error: "Enter a valid date." };
  const lines = readLines(tidy(f.get("lines")).slice(0, 50_000));
  if (typeof lines === "string") return { error: lines };
  const total = billTotal(lines);
  if (total > MAX) return { error: "That bill is too large." };
  const notes = s(f, "notes", 300);
  const arrived = f.get("arrived") === "on";
  const paidNow = id ? 0 : (whole(s(f, "paidNow") || "0", 0, MAX) ?? -1);
  if (paidNow < 0) return { error: "Enter how much you paid now, or leave it empty." };
  if (paidNow > total) return { error: "You can't pay more than the bill total." };
  const from = readPayFrom(s(f, "payFrom", 60));

  // Every product picked must exist, and every new design's category too
  const pickedIds = [...new Set(lines.flatMap((l) => (l.productId ? [l.productId] : [])))];
  const catIds = [...new Set(lines.flatMap((l) => (l.productId ? [] : [l.categoryId])))];
  const [products, cats] = await Promise.all([
    db.product.findMany({ where: { id: { in: pickedIds } }, select: { id: true, name: true } }),
    db.category.count({ where: { id: { in: catIds } } }),
  ]);
  if (products.length !== pickedIds.length) return { error: "One of the products was deleted. Please pick it again." };
  if (cats !== catIds.length) return { error: "One of the categories was deleted. Please choose again." };
  const nameOf = new Map(products.map((p) => [p.id, p.name]));

  try {
    const purchaseId = await db.$transaction(
      async (tx) => {
        const supplier = await tx.supplier.upsert({
          where: { name: supplierName },
          update: supplierPhone ? { phone: supplierPhone } : {},
          create: { name: supplierName, phone: supplierPhone },
        });
        let droppedNew: string[] = [];
        let wasNew = new Set<string>();
        if (id) {
          await lockBill(tx, id);
          const bill = await tx.purchase.findUnique({ where: { id }, include: { items: true, payments: { select: { amount: true } } } });
          if (!bill) throw new Stop("That bill no longer exists.");
          if (bill.status !== "ORDERED") throw new Stop("Received bills can't be edited.");
          if (total < bill.total - owedOn(bill.total, bill.payments)) throw new Stop("The bill can't be less than what you've already paid.");
          const keep = new Set(pickedIds);
          droppedNew = bill.items.filter((i) => i.isNew && i.productId && !keep.has(i.productId)).map((i) => i.productId!);
          // Lines that were new designs on an earlier save stay marked as new
          wasNew = new Set(bill.items.filter((i) => i.isNew && i.productId).map((i) => i.productId!));
          await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
        }
        const items: Prisma.PurchaseItemCreateManyPurchaseInput[] = [];
        for (const l of lines) {
          if (l.productId) {
            items.push({ productId: l.productId, name: nameOf.get(l.productId) ?? "", quantity: l.quantity, unitCost: l.unitCost, isNew: wasNew.has(l.productId) });
            continue;
          }
          const product = await tx.product.create({
            data: { name: l.name, slug: await uniqueSlug(tx, l.name), price: l.price, costPrice: l.unitCost, categoryId: l.categoryId, stock: 0, sizes: "", active: false },
          });
          items.push({ productId: product.id, name: l.name, quantity: l.quantity, unitCost: l.unitCost, isNew: true });
        }
        let purchaseId = id;
        if (id) {
          await tx.purchase.update({ where: { id }, data: { supplierId: supplier.id, date: date ?? undefined, notes, total, items: { createMany: { data: items } } } });
        } else {
          const bill = await tx.purchase.create({ data: { supplierId: supplier.id, date: date ?? new Date(), notes, total, createdBy: actor.name, items: { createMany: { data: items } } } });
          purchaseId = bill.id;
        }
        await dropUnusedNewProducts(tx, droppedNew);
        if (paidNow > 0) await payInTx(tx, { purchaseId, amount: paidNow, from, date: date ?? new Date(), notes: "Paid with the bill", supplierName });
        if (!id && arrived) await receiveInTx(tx, purchaseId, (i) => i.quantity);
        return purchaseId;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
    await audit(actor, id ? "purchase.update" : "purchase.create", supplierName, `${formatPrice(total)}${paidNow ? `, paid ${paidNow}` : ""}${!id && arrived ? ", received" : ""}`);
    refresh();
    return { ok: true, id: purchaseId, message: id ? "Bill updated." : arrived ? "Bill saved and stock added." : "Bill saved. Mark it as received when the suits arrive." };
  } catch (e) {
    if (e instanceof Stop) return { error: e.message };
    throw e;
  }
}

export async function receivePurchase(_: FinState, f: FormData): Promise<FinState> {
  const actor = await requireStaff("ledger");
  const id = s(f, "id", 40);
  try {
    await db.$transaction(async (tx) => {
      await lockBill(tx, id);
      await receiveInTx(tx, id, (item) => whole(s(f, `received_${item.id}`), 0, item.quantity) ?? item.quantity);
    });
  } catch (e) {
    if (e instanceof Stop) return { error: e.message };
    throw e;
  }
  await audit(actor, "purchase.receive", id);
  refresh();
  return { ok: true, message: "Marked as received. Stock added." };
}

export async function addSupplierPayment(_: FinState, f: FormData): Promise<FinState> {
  const actor = await requireStaff("ledger");
  const purchaseId = s(f, "purchaseId", 40);
  const amount = whole(s(f, "amount"), 1, MAX);
  if (amount === null) return { error: "Enter an amount." };
  const date = readDate(s(f, "date"));
  if (date === undefined) return { error: "Enter a valid date." };
  const from = readPayFrom(s(f, "payFrom", 60));
  let supplier = "";
  try {
    await db.$transaction(async (tx) => {
      await lockBill(tx, purchaseId);
      const bill = await tx.purchase.findUnique({ where: { id: purchaseId }, include: { supplier: true, payments: { select: { amount: true } } } });
      if (!bill) throw new Stop("That bill no longer exists.");
      const owed = owedOn(bill.total, bill.payments);
      if (amount > owed) throw new Stop(owed <= 0 ? "This bill is already fully paid." : `Only ${formatPrice(owed)} is still owed on this bill.`);
      supplier = bill.supplier.name;
      await payInTx(tx, { purchaseId, amount, from, date: date ?? new Date(), notes: s(f, "notes", 200), supplierName: supplier });
    });
  } catch (e) {
    if (e instanceof Stop) return { error: e.message };
    throw e;
  }
  await audit(actor, "purchase.payment", supplier, String(amount));
  refresh();
  return { ok: true, message: "Payment recorded." };
}

export async function deleteSupplierPayment(id: string): Promise<FinState> {
  const actor = await requireStaff("ledger");
  const payment = await db.supplierPayment.findUnique({ where: { id }, include: { purchase: { include: { supplier: true } } } });
  if (!payment) return { error: "That payment no longer exists." };
  await db.$transaction(async (tx) => {
    await lockBill(tx, payment.purchaseId);
    await undoPayment(tx, payment);
  });
  await audit(actor, "purchase.payment_delete", payment.purchase.supplier.name, String(payment.amount));
  await alertMoneyDeleted(actor, `a payment to ${payment.purchase.supplier.name}`, payment.amount);
  refresh();
  return { ok: true, message: "Payment deleted." };
}

export async function deletePurchase(id: string): Promise<FinState> {
  const actor = await requireStaff("ledger");
  let summary = { supplier: "", total: 0 };
  try {
    await db.$transaction(
      async (tx) => {
        await lockBill(tx, id);
        const bill = await tx.purchase.findUnique({ where: { id }, include: { supplier: true, payments: true, items: { include: { product: { select: { stock: true } } } } } });
        if (!bill) throw new Stop("That bill no longer exists.");
        summary = { supplier: bill.supplier.name, total: bill.total };
        if (bill.status === "RECEIVED") {
          const still = bill.items.filter((i) => i.productId && i.product && i.receivedQty > 0);
          if (!canUndoReceived(still.map((i) => ({ receivedQty: i.receivedQty, stock: i.product!.stock })))) {
            throw new Stop("Some of these suits have already sold, so this bill can't be deleted. Record a correction with a new bill or a stock change instead.");
          }
          for (const i of still) {
            const res = await tx.product.updateMany({ where: { id: i.productId!, stock: { gte: i.receivedQty } }, data: { stock: { decrement: i.receivedQty } } });
            if (res.count === 0) throw new Stop("Some of these suits just sold, so this bill can't be deleted.");
          }
        }
        for (const p of bill.payments) await undoPayment(tx, p);
        const created = bill.items.filter((i) => i.isNew && i.productId).map((i) => i.productId!);
        await tx.purchase.delete({ where: { id } });
        if (bill.status === "ORDERED") await dropUnusedNewProducts(tx, created);
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  } catch (e) {
    if (e instanceof Stop) return { error: e.message };
    throw e;
  }
  await audit(actor, "purchase.delete", summary.supplier, String(summary.total));
  await alertMoneyDeleted(actor, `a bill from ${summary.supplier}`, summary.total);
  refresh();
  return { ok: true, message: "Bill deleted." };
}
