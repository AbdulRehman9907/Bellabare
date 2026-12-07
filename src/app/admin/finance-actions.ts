"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { cut, readDate, tidy, wholeNumber } from "@/lib/input";
import { alertMoneyDeleted } from "@/lib/money-alert";
import { partnerMoney } from "@/lib/partner-money";
import { formatPrice } from "@/lib/utils";

export type FinState = { ok?: boolean; error?: string; message?: string; id?: string } | null;
const s = (f: FormData, k: string, max = 200) => cut(tidy(f.get(k)).trim(), max);

const MAX = 100_000_000;
/** A whole amount. Anything that isn't a number, or is far too large, becomes 0, which the forms refuse. */
const amt = (f: FormData, k: string) => {
  const v = Math.round(Number(s(f, k)));
  return Number.isFinite(v) && Math.abs(v) <= MAX ? v : 0;
};

/* ---------- Accounts ---------- */

export async function saveAccount(_: FinState, f: FormData): Promise<FinState> {
  const actor = await requireStaff("ledger");
  const id = s(f, "id", 40);
  const name = s(f, "name", 60);
  const type = s(f, "type");
  if (!name) return { error: "Account name is required." };
  if (!["CASH", "BANK", "WALLET"].includes(type)) return { error: "Choose an account type." };
  if (!id && s(f, "balance") && wholeNumber(s(f, "balance"), MAX) === null) return { error: "Enter a valid opening balance." };
  const data = { name, type, bankName: s(f, "bankName", 60), accountNumber: s(f, "accountNumber", 40), isDefault: f.get("isDefault") === "on" };
  await db.$transaction(async (tx) => {
    if (data.isDefault) await tx.account.updateMany({ data: { isDefault: false } });
    if (id) await tx.account.update({ where: { id }, data });
    else await tx.account.create({ data: { ...data, balance: Math.max(0, amt(f, "balance")) } });
  });
  await audit(actor, id ? "account.update" : "account.create", name);
  revalidatePath("/admin/ledger");
  return { ok: true, message: id ? "Account updated." : "Account added." };
}

export async function adjustAccount(_: FinState, f: FormData): Promise<FinState> {
  const actor = await requireStaff("ledger");
  const id = s(f, "id", 40);
  const amount = amt(f, "amount");
  const reason = s(f, "reason", 120);
  if (!amount) return { error: "Enter an amount (negative to withdraw)." };
  if (!reason) return { error: "Add a reason for the adjustment." };
  const acc = await db.account.update({ where: { id }, data: { balance: { increment: amount } } });
  await audit(actor, "account.adjust", acc.name, `${amount > 0 ? "+" : ""}${amount} · ${reason}`);
  revalidatePath("/admin/ledger");
  return { ok: true, message: "Balance updated." };
}

export async function transferFunds(_: FinState, f: FormData): Promise<FinState> {
  const actor = await requireStaff("ledger");
  const from = s(f, "from", 40);
  const to = s(f, "to", 40);
  const amount = amt(f, "amount");
  if (!from || !to || from === to) return { error: "Choose two different accounts." };
  if (amount <= 0) return { error: "Enter a positive amount." };
  try {
    await db.$transaction(async (tx) => {
      const res = await tx.account.updateMany({ where: { id: from, balance: { gte: amount } }, data: { balance: { decrement: amount } } });
      if (res.count === 0) throw new Error("FUNDS");
      const moved = await tx.account.updateMany({ where: { id: to }, data: { balance: { increment: amount } } });
      if (moved.count === 0) throw new Error("GONE");
    });
  } catch (e) {
    if ((e as Error).message === "FUNDS") return { error: "Not enough balance in the source account." };
    if ((e as Error).message === "GONE") return { error: "That account no longer exists." };
    throw e;
  }
  await audit(actor, "account.transfer", `${from} → ${to}`, String(amount));
  revalidatePath("/admin/ledger");
  return { ok: true, message: "Transfer recorded." };
}

export async function deleteAccount(id: string): Promise<FinState> {
  const actor = await requireStaff("ledger");
  const acc = await db.account.findUniqueOrThrow({ where: { id } });
  // Checked in the delete itself, so money added a moment ago can't disappear with the account
  const { count } = await db.account.deleteMany({ where: { id: acc.id, balance: 0 } });
  if (!count) return { error: "Move the balance out before deleting this account." };
  await audit(actor, "account.delete", acc.name);
  revalidatePath("/admin/ledger");
  return { ok: true };
}

/* ---------- Expenses ---------- */

export async function saveExpense(_: FinState, f: FormData): Promise<FinState> {
  const actor = await requireStaff("ledger");
  const title = s(f, "title", 120);
  const amount = amt(f, "amount");
  const accountId = s(f, "accountId", 40) || null;
  if (!title) return { error: "Describe the expense." };
  if (amount <= 0) return { error: "Enter a positive amount." };
  const date = readDate(s(f, "date"));
  if (date === undefined) return { error: "Enter a valid date." };
  try {
    await db.$transaction(async (tx) => {
      if (accountId) {
        const res = await tx.account.updateMany({ where: { id: accountId, balance: { gte: amount } }, data: { balance: { decrement: amount } } });
        if (res.count === 0) throw new Error("FUNDS");
      }
      await tx.expense.create({
        data: { title, amount, category: s(f, "category", 40) || "Other", recipient: s(f, "recipient", 80), notes: s(f, "notes", 300), date: date ?? new Date(), accountId, loggedBy: actor.name },
      });
    });
  } catch (e) {
    if ((e as Error).message === "FUNDS") return { error: "That account doesn't have enough balance." };
    throw e;
  }
  await audit(actor, "expense.create", title, String(amount));
  revalidatePath("/admin/ledger");
  revalidatePath("/admin");
  return { ok: true, message: "Expense logged." };
}

export async function deleteExpense(id: string) {
  const actor = await requireStaff("ledger");
  const e = await db.expense.findUniqueOrThrow({ where: { id } });
  await db.$transaction(async (tx) => {
    // Refund the account the expense was paid from
    if (e.accountId) await tx.account.updateMany({ where: { id: e.accountId }, data: { balance: { increment: e.amount } } });
    await tx.expense.delete({ where: { id } });
  });
  await audit(actor, "expense.delete", e.title, String(e.amount));
  await alertMoneyDeleted(actor, `the expense “${e.title}”`, e.amount);
  revalidatePath("/admin/ledger");
}

/* ---------- Partners ---------- */

export async function savePartner(_: FinState, f: FormData): Promise<FinState> {
  const actor = await requireStaff("partners");
  const id = s(f, "id", 40);
  const name = s(f, "name", 60);
  if (!name) return { error: "Partner name is required." };
  const splitPct = Math.max(0, Math.min(100, Number(s(f, "splitPct")) || 0));
  // The login must be a super admin who isn't already linked to another partner
  const userId = s(f, "userId", 40) || null;
  if (userId) {
    const login = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (login?.role !== "SUPERADMIN") return { error: "Only a super admin login can be linked to a partner." };
    const taken = await db.partner.findFirst({ where: { userId, NOT: { id: id || undefined } }, select: { name: true } });
    if (taken) return { error: `That login is already linked to ${taken.name}.` };
  }
  if (id) await db.partner.update({ where: { id }, data: { name, email: s(f, "email", 120), splitPct, userId } });
  else await db.partner.create({ data: { name, email: s(f, "email", 120), splitPct, userId } });
  await audit(actor, id ? "partner.update" : "partner.create", name);
  revalidatePath("/admin/partners");
  return { ok: true, message: "Partner saved." };
}

export async function deletePartner(id: string): Promise<FinState> {
  const actor = await requireStaff("partners");
  const partner = await db.partner.findUnique({ where: { id }, include: { _count: { select: { investments: true, payouts: true, supplierPayments: true } } } });
  if (!partner) return { error: "That partner no longer exists." };
  if (partner._count.investments || partner._count.payouts || partner._count.supplierPayments) {
    return { error: `${partner.name} has money records, so they can't be removed. Use the split statement to settle them instead.` };
  }
  await db.partner.delete({ where: { id } });
  await audit(actor, "partner.delete", partner.name);
  revalidatePath("/admin/partners");
  return { ok: true, message: "Partner removed." };
}

class Stop extends Error {}
const stopped = (e: unknown): FinState => {
  if (e instanceof Stop) return { error: e.message };
  throw e;
};

export async function addInvestment(_: FinState, f: FormData): Promise<FinState> {
  const actor = await requireStaff("partners");
  const partnerId = s(f, "partnerId", 40);
  const amount = amt(f, "amount");
  const accountId = s(f, "accountId", 40) || null;
  const partner = await db.partner.findUnique({ where: { id: partnerId }, select: { id: true, leftAt: true } });
  if (!partner) return { error: "Choose a partner." };
  if (partner.leftAt) return { error: "That partner has left the business." };
  if (amount === 0) return { error: "Enter an amount (negative for a withdrawal)." };
  const date = readDate(s(f, "date"));
  if (date === undefined) return { error: "Enter a valid date." };
  try {
    const inv = await db.$transaction(async (tx) => {
      if (accountId) {
        // Money in raises the balance; a withdrawal must be covered by it
        const res = amount > 0
          ? await tx.account.updateMany({ where: { id: accountId }, data: { balance: { increment: amount } } })
          : await tx.account.updateMany({ where: { id: accountId, balance: { gte: -amount } }, data: { balance: { decrement: -amount } } });
        if (res.count === 0) throw new Stop(amount > 0 ? "That account no longer exists." : "That account doesn't have enough money for this withdrawal.");
      }
      return tx.investment.create({
        data: { partnerId, amount, accountId, source: s(f, "source", 60) || "Bank Transfer", notes: s(f, "notes", 200), date: date ?? new Date() },
        include: { partner: true },
      });
    });
    await audit(actor, "partner.investment", inv.partner.name, String(amount));
  } catch (e) {
    return stopped(e);
  }
  revalidatePath("/admin/partners");
  revalidatePath("/admin/ledger");
  return { ok: true, message: amount > 0 ? "Money in recorded." : "Withdrawal recorded." };
}

export async function deleteInvestment(id: string): Promise<FinState> {
  const actor = await requireStaff("partners");
  const inv = await db.investment.findUnique({ where: { id }, include: { partner: true, supplierPayment: { select: { id: true } } } });
  if (!inv) return { error: "That entry no longer exists." };
  if (inv.supplierPayment) return { error: "This came from paying a supplier. Delete that payment on its bill instead." };
  if (inv.partner.leftAt) return { error: "This partner has been settled, so their records are final." };
  try {
    await db.$transaction(async (tx) => {
      if (inv.accountId) {
        const res = inv.amount > 0
          ? await tx.account.updateMany({ where: { id: inv.accountId, balance: { gte: inv.amount } }, data: { balance: { decrement: inv.amount } } })
          : await tx.account.updateMany({ where: { id: inv.accountId }, data: { balance: { increment: -inv.amount } } });
        if (res.count === 0 && inv.amount > 0) throw new Stop("The account it went into doesn't have that much money left, so this can't be undone.");
      }
      await tx.investment.delete({ where: { id } });
    });
  } catch (e) {
    return stopped(e);
  }
  await audit(actor, "partner.investment_delete", inv.partner.name, String(inv.amount));
  await alertMoneyDeleted(actor, `${inv.partner.name}'s ${inv.amount > 0 ? "money in" : "withdrawal"}`, Math.abs(inv.amount));
  revalidatePath("/admin/partners");
  revalidatePath("/admin/ledger");
  return { ok: true, message: "Entry deleted." };
}

export async function addPayout(_: FinState, f: FormData): Promise<FinState> {
  const actor = await requireStaff("partners");
  const partnerId = s(f, "partnerId", 40);
  const amount = amt(f, "amount");
  const accountId = s(f, "accountId", 40) || null;
  const partner = await db.partner.findUnique({ where: { id: partnerId }, select: { name: true, leftAt: true } });
  if (!partner) return { error: "Choose a partner." };
  if (partner.leftAt) return { error: "That partner has already been settled." };
  if (amount <= 0) return { error: "Enter the amount paid." };
  const date = readDate(s(f, "date"));
  if (date === undefined) return { error: "Enter a valid date." };
  try {
    await db.$transaction(async (tx) => {
      if (accountId) {
        const res = await tx.account.updateMany({ where: { id: accountId, balance: { gte: amount } }, data: { balance: { decrement: amount } } });
        if (res.count === 0) throw new Stop("That account doesn't have enough money.");
      }
      await tx.profitPayout.create({ data: { partnerId, amount, accountId, date: date ?? new Date(), notes: s(f, "notes", 200) } });
    });
  } catch (e) {
    return stopped(e);
  }
  await audit(actor, "partner.payout", partner.name, String(amount));
  revalidatePath("/admin/partners");
  revalidatePath("/admin/ledger");
  return { ok: true, message: `Profit paid to ${partner.name} recorded.` };
}

export async function deletePayout(id: string): Promise<FinState> {
  const actor = await requireStaff("partners");
  const payout = await db.profitPayout.findUnique({ where: { id }, include: { partner: true } });
  if (!payout) return { error: "That payout no longer exists." };
  if (payout.partner.leftAt) return { error: "This partner has been settled, so their payouts are final." };
  await db.$transaction(async (tx) => {
    if (payout.accountId) await tx.account.updateMany({ where: { id: payout.accountId }, data: { balance: { increment: payout.amount } } });
    await tx.profitPayout.delete({ where: { id } });
  });
  await audit(actor, "partner.payout_delete", payout.partner.name, String(payout.amount));
  await alertMoneyDeleted(actor, `a profit payment to ${payout.partner.name}`, payout.amount);
  revalidatePath("/admin/partners");
  revalidatePath("/admin/ledger");
  return { ok: true, message: "Payout deleted." };
}

/**
 * Pays a partner out and marks them as left. They get their figure from the split statement:
 * part in suits (taken out of stock at cost) and the rest in money from an account.
 */
export async function settlePartner(_: FinState, f: FormData): Promise<FinState> {
  const actor = await requireStaff("partners");
  const partnerId = s(f, "partnerId", 40);
  const accountId = s(f, "accountId", 40) || null;
  let stock: { productId: string; quantity: number }[] = [];
  try {
    const raw = JSON.parse(tidy(f.get("stock")).slice(0, 20_000) || "[]");
    stock = (Array.isArray(raw) ? raw : []).slice(0, 50).map((r: Record<string, unknown>) => ({ productId: cut(tidy(r?.productId), 40), quantity: Math.round(Number(r?.quantity)) }));
  } catch {
    return { error: "Something went wrong reading the suits. Please try again." };
  }
  if (stock.some((l) => !l.productId || !Number.isFinite(l.quantity) || l.quantity < 1 || l.quantity > 10_000)) return { error: "Each suit line needs a product and a quantity." };
  let name = "";
  let figure = 0;
  try {
    await db.$transaction(
      async (tx) => {
        // One settlement at a time, and the figures are worked out again inside, so they can't be stale
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(424202)`;
        const money = await partnerMoney(tx);
        const partner = money.active.find((p) => p.id === partnerId);
        if (!partner) throw new Stop("That partner has already been settled or doesn't exist.");
        name = partner.name;
        figure = money.statement.final[partner.id] ?? 0;
        if (figure < 0) throw new Stop(`${partner.name} owes the business ${formatPrice(-figure)}. Record that money coming in first, then settle.`);
        let stockWorth = 0;
        for (const l of stock) {
          const product = await tx.product.findUnique({ where: { id: l.productId }, select: { name: true, costPrice: true } });
          if (!product) throw new Stop("One of the suits was deleted. Please choose again.");
          const res = await tx.product.updateMany({ where: { id: l.productId, stock: { gte: l.quantity } }, data: { stock: { decrement: l.quantity } } });
          if (res.count === 0) throw new Stop(`There aren't ${l.quantity} of “${product.name}” in stock.`);
          stockWorth += product.costPrice * l.quantity;
        }
        const cash = figure - stockWorth;
        if (cash < 0) throw new Stop(`Those suits are worth ${formatPrice(stockWorth)} at cost, more than ${partner.name}'s ${formatPrice(figure)}. Take fewer suits.`);
        if (cash > 0 && accountId) {
          const res = await tx.account.updateMany({ where: { id: accountId, balance: { gte: cash } }, data: { balance: { decrement: cash } } });
          if (res.count === 0) throw new Stop(`That account doesn't have ${formatPrice(cash)}.`);
        }
        // Their profit part is a payout and the rest is their capital coming back. Neither points at an account:
        // the money has already moved above, and these records are final.
        const owed = money.balances[partner.id]?.owed ?? 0;
        const profitPart = Math.max(0, Math.min(owed, figure));
        const note = `Settlement${stockWorth ? `, ${formatPrice(stockWorth)} in suits` : ""}`;
        if (profitPart > 0) await tx.profitPayout.create({ data: { partnerId, amount: profitPart, notes: note } });
        if (figure - profitPart !== 0) await tx.investment.create({ data: { partnerId, amount: -(figure - profitPart), source: "Settlement", notes: note } });
        await tx.partner.update({ where: { id: partnerId }, data: { leftAt: new Date(), settledProfit: money.balances[partner.id]?.profitShare ?? 0 } });
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  } catch (e) {
    return stopped(e);
  }
  await audit(actor, "partner.settle", name, String(figure));
  revalidatePath("/admin/partners");
  revalidatePath("/admin/ledger");
  revalidatePath("/admin/products");
  return { ok: true, message: `${name} has been settled.` };
}

export async function setSplitModel(model: string) {
  const actor = await requireStaff("partners");
  if (!["CAPITAL", "EQUAL", "CUSTOM"].includes(model)) return;
  await db.setting.upsert({ where: { key: "splitModel" }, update: { value: model }, create: { key: "splitModel", value: model } });
  await audit(actor, "partner.split_model", model);
  revalidatePath("/admin/partners");
}
