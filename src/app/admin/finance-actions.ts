"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { cut, readDate, tidy, wholeNumber } from "@/lib/input";

export type FinState = { ok?: boolean; error?: string; message?: string } | null;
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
  revalidatePath("/admin/ledger");
}

/* ---------- Partners ---------- */

export async function savePartner(_: FinState, f: FormData): Promise<FinState> {
  const actor = await requireStaff("partners");
  const id = s(f, "id", 40);
  const name = s(f, "name", 60);
  if (!name) return { error: "Partner name is required." };
  const splitPct = Math.max(0, Math.min(100, Number(s(f, "splitPct")) || 0));
  if (id) await db.partner.update({ where: { id }, data: { name, email: s(f, "email", 120), splitPct } });
  else await db.partner.create({ data: { name, email: s(f, "email", 120), splitPct } });
  await audit(actor, id ? "partner.update" : "partner.create", name);
  revalidatePath("/admin/partners");
  return { ok: true, message: "Partner saved." };
}

export async function deletePartner(id: string) {
  const actor = await requireStaff("partners");
  const p = await db.partner.delete({ where: { id } });
  await audit(actor, "partner.delete", p.name);
  revalidatePath("/admin/partners");
}

export async function addInvestment(_: FinState, f: FormData): Promise<FinState> {
  const actor = await requireStaff("partners");
  const partnerId = s(f, "partnerId", 40);
  const amount = amt(f, "amount");
  if (!(await db.partner.findUnique({ where: { id: partnerId }, select: { id: true } }))) return { error: "Choose a partner." };
  if (amount === 0) return { error: "Enter an amount (negative for a withdrawal)." };
  const date = readDate(s(f, "date"));
  if (date === undefined) return { error: "Enter a valid date." };
  const inv = await db.investment.create({
    data: { partnerId, amount, source: s(f, "source", 60) || "Bank Transfer", notes: s(f, "notes", 200), date: date ?? new Date() },
    include: { partner: true },
  });
  await audit(actor, "partner.investment", inv.partner.name, String(amount));
  revalidatePath("/admin/partners");
  return { ok: true, message: "Capital entry recorded." };
}

export async function deleteInvestment(id: string) {
  const actor = await requireStaff("partners");
  const inv = await db.investment.delete({ where: { id }, include: { partner: true } });
  await audit(actor, "partner.investment_delete", inv.partner.name, String(inv.amount));
  revalidatePath("/admin/partners");
}

export async function setSplitModel(model: string) {
  const actor = await requireStaff("partners");
  if (!["CAPITAL", "EQUAL", "CUSTOM"].includes(model)) return;
  await db.setting.upsert({ where: { key: "splitModel" }, update: { value: model }, create: { key: "splitModel", value: model } });
  await audit(actor, "partner.split_model", model);
  revalidatePath("/admin/partners");
}
