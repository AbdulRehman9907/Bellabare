import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { getSplitModel } from "./settings";
import { netProfit, profitShares } from "./finance";
import { partnerBalances, splitStatement } from "./inventory";
import { stockValue, supplierOwed } from "./purchase-data";

type Db = typeof db | Prisma.TransactionClient;

/**
 * Everything the Partners page, the split statement and settling need, worked out in one place
 * so the numbers on screen are the numbers used when money moves.
 */
export async function partnerMoney(client: Db = db) {
  const [model, partners, sales, expenses, accounts] = await Promise.all([
    getSplitModel(),
    client.partner.findMany({ orderBy: { createdAt: "asc" }, include: { investments: { select: { amount: true } }, payouts: { select: { amount: true } } } }),
    client.order.aggregate({ where: { status: { not: "CANCELLED" } }, _sum: { total: true, refundAmount: true, costTotal: true } }),
    client.expense.aggregate({ _sum: { amount: true } }),
    client.account.aggregate({ _sum: { balance: true } }),
  ]);
  const [stock, owedToSuppliers] = await Promise.all([stockValue(client), supplierOwed(client)]);
  const revenue = (sales._sum.total ?? 0) - (sales._sum.refundAmount ?? 0);
  const cogs = sales._sum.costTotal ?? 0;
  const spent = expenses._sum.amount ?? 0;
  const profit = netProfit({ revenue, cogs, expenses: spent });

  const sum = (rows: { amount: number }[]) => rows.reduce((a, r) => a + r.amount, 0);
  const all = partners.map((p) => ({ ...p, capital: sum(p.investments), paid: sum(p.payouts) }));
  const active = all.filter((p) => !p.leftAt);
  // Profit already taken by partners who left isn't shared out again
  const pool = profit - all.filter((p) => p.leftAt).reduce((a, p) => a + p.settledProfit, 0);
  const shares = profitShares(active, model);
  const balances = partnerBalances(active.map((p) => ({ id: p.id, capital: p.capital, share: shares[p.id] ?? 0, paid: p.paid })), pool);
  const cash = accounts._sum.balance ?? 0;
  const statement = splitStatement({
    cash,
    stockValue: stock,
    supplierOwed: owedToSuppliers,
    balances: Object.fromEntries(active.map((p) => [p.id, balances[p.id].balance])),
    shares,
  });
  return { model, revenue, cogs, spent, profit, pool, cash, stock, owedToSuppliers, all, active, shares, balances, statement };
}
