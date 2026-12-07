import Link from "next/link";
import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { EXPENSE_CATEGORIES, netProfit } from "@/lib/finance";
import { cn, formatDate, formatPrice } from "@/lib/utils";
import { param } from "@/lib/input";
import { Card, CardHeader, Empty, PageHeader, Td, Th } from "@/components/admin/ui";
import { AccountsPanel, ExpenseDelete, ExpenseForm } from "@/components/admin/ledger-forms";

export const metadata = { title: "Ledger" };

const RANGES: Record<string, number> = { "30": 30, "90": 90, "365": 365 };

export default async function LedgerPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  await requirePage("ledger");
  const raw = await searchParams;
  const range = param(raw.range);
  const sp = { range: Object.hasOwn(RANGES, range) ? range : undefined, category: param(raw.category, 40) || undefined };
  const days = RANGES[sp.range ?? "30"];
  const since = new Date(Date.now() - days * 86400000);
  const settings = await getSettings();
  const p = (n: number) => formatPrice(n, settings.currency);

  const [accounts, expenses, sales, byCategory] = await Promise.all([
    db.account.findMany({ orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] }),
    db.expense.findMany({ where: { date: { gte: since }, ...(sp.category ? { category: sp.category } : {}) }, orderBy: { date: "desc" }, include: { account: { select: { name: true } } }, take: 300 }),
    db.order.aggregate({ where: { createdAt: { gte: since }, status: { not: "CANCELLED" } }, _sum: { total: true, refundAmount: true, costTotal: true, shipping: true }, _count: true }),
    db.expense.groupBy({ by: ["category"], where: { date: { gte: since } }, _sum: { amount: true }, orderBy: { _sum: { amount: "desc" } } }),
  ]);

  const revenue = (sales._sum.total ?? 0) - (sales._sum.refundAmount ?? 0);
  const cogs = sales._sum.costTotal ?? 0;
  const spent = byCategory.reduce((a, c) => a + (c._sum.amount ?? 0), 0);
  const profit = netProfit({ revenue, cogs, expenses: spent });
  const cash = accounts.reduce((a, c) => a + c.balance, 0);
  const qs = (patch: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    Object.entries({ range: sp.range, category: sp.category, ...patch }).forEach(([k, v]) => v && u.set(k, v));
    return `/admin/ledger?${u}`;
  };

  return (
    <>
      <PageHeader title="Ledger" description="Expenses, payment accounts and profit. Visible to super admins only.">
        <div className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {Object.keys(RANGES).map((r) => (
            <Link key={r} href={qs({ range: r })} className={cn("shrink-0 rounded-full px-3 py-1.5 text-[13px]", String(days) === r ? "bg-ink text-paper" : "border border-line bg-white text-muted hover:text-ink")}>{r === "365" ? "1 year" : `${r} days`}</Link>
          ))}
        </div>
      </PageHeader>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          ["Revenue", p(revenue), `${sales._count} orders`],
          ["Cost of goods", p(cogs), revenue ? `${Math.round((cogs / revenue) * 100)}% of revenue` : "—"],
          ["Expenses", p(spent), `${byCategory.length} categories`],
          ["Net profit", p(profit), revenue ? `${Math.round((profit / revenue) * 100)}% margin` : "—"],
          ["Cash on hand", p(cash), `${accounts.length} accounts`],
        ].map(([l, v, sub], i) => (
          <Card key={l} className={cn("min-w-0 p-4 md:p-5", i === 4 && "col-span-2 lg:col-span-1", i === 3 && (profit >= 0 ? "border-olive/40" : "border-wine/40"))}>
            <p className="text-xs text-muted">{l}</p>
            <p className={cn("mt-2 truncate font-serif text-[22px] leading-tight tabular-nums xl:text-[26px]", i === 3 && (profit >= 0 ? "text-olive" : "text-wine"))}>{v}</p>
            <p className="mt-1 text-xs text-muted">{sub}</p>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Card className="overflow-hidden">
            <CardHeader title="Expenses">
              <form className="flex gap-2">
                {sp.range && <input type="hidden" name="range" value={sp.range} />}
                <select name="category" defaultValue={sp.category ?? ""} className="field h-8 w-auto text-xs">
                  <option value="">All categories</option>
                  {[...new Set([...EXPENSE_CATEGORIES, ...byCategory.map((c) => c.category)])].map((c) => <option key={c}>{c}</option>)}
                </select>
                <button className="btn-light h-8 px-3 text-xs">Filter</button>
              </form>
            </CardHeader>
            {expenses.length === 0 ? <Empty title="No expenses in this period" /> : (
              <>
              <ul className="divide-y divide-line md:hidden">
                {expenses.map((e) => (
                  <li key={e.id} className="flex items-start gap-3 px-4 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{e.title}</p>
                      <p className="mt-0.5 text-xs text-muted">{formatDate(e.date)}, {e.category}{e.account ? `, from ${e.account.name}` : ""}</p>
                      {(e.recipient || e.loggedBy) && <p className="text-xs text-muted">{[e.recipient, e.loggedBy && `logged by ${e.loggedBy}`].filter(Boolean).join(", ")}</p>}
                    </div>
                    <p className="shrink-0 text-sm font-medium tabular-nums">{p(e.amount)}</p>
                    <ExpenseDelete id={e.id} title={e.title} />
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="border-b border-line"><tr><Th>Date</Th><Th>Expense</Th><Th>Category</Th><Th>Paid from</Th><Th className="text-right">Amount</Th><Th /></tr></thead>
                  <tbody className="divide-y divide-line">
                    {expenses.map((e) => (
                      <tr key={e.id} className="hover:bg-paper">
                        <Td className="whitespace-nowrap text-muted">{formatDate(e.date)}</Td>
                        <Td>{e.title}<span className="block text-xs text-muted">{[e.recipient, e.loggedBy && `logged by ${e.loggedBy}`].filter(Boolean).join(", ")}</span></Td>
                        <Td><span className="rounded-full bg-sand px-2 py-0.5 text-xs">{e.category}</span></Td>
                        <Td className="text-muted">{e.account?.name ?? "—"}</Td>
                        <Td className="whitespace-nowrap text-right font-medium">{p(e.amount)}</Td>
                        <Td className="w-10"><ExpenseDelete id={e.id} title={e.title} /></Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </Card>

          <Card>
            <CardHeader title="Spending by category" />
            <ul className="space-y-3 p-4 md:p-5">
              {byCategory.length === 0 && <li className="text-sm text-muted">Nothing yet.</li>}
              {byCategory.map((c) => (
                <li key={c.category}>
                  <div className="flex justify-between text-sm"><span>{c.category}</span><span>{p(c._sum.amount ?? 0)}</span></div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sand"><div className="h-full bg-ink" style={{ width: `${spent ? ((c._sum.amount ?? 0) / spent) * 100 : 0}%` }} /></div>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="space-y-4">
          <ExpenseForm accounts={accounts.map((a) => ({ id: a.id, name: a.name, balance: a.balance }))} categories={[...EXPENSE_CATEGORIES]} currency={settings.currency} />
          <AccountsPanel accounts={accounts.map((a) => ({ id: a.id, name: a.name, type: a.type, bankName: a.bankName, accountNumber: a.accountNumber, balance: a.balance, isDefault: a.isDefault }))} currency={settings.currency} />
        </div>
      </div>
    </>
  );
}
