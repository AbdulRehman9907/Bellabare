import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { getSettings, getSplitModel } from "@/lib/settings";
import { netProfit, profitShares } from "@/lib/finance";
import { formatDate, formatPrice } from "@/lib/utils";
import { Card, CardHeader, PageHeader } from "@/components/admin/ui";
import { InvestmentDelete, InvestmentForm, PartnerForm, SplitModelPicker } from "@/components/admin/partner-forms";

export const metadata = { title: "Partner equity" };

export default async function PartnersPage() {
  await requirePage("partners");
  const [settings, model, partners, sales, expenses] = await Promise.all([
    getSettings(),
    getSplitModel(),
    db.partner.findMany({ orderBy: { createdAt: "asc" }, include: { investments: { orderBy: { date: "desc" } } } }),
    db.order.aggregate({ where: { status: { not: "CANCELLED" } }, _sum: { total: true, refundAmount: true, costTotal: true } }),
    db.expense.aggregate({ _sum: { amount: true } }),
  ]);
  const p = (n: number) => formatPrice(n, settings.currency);
  const revenue = (sales._sum.total ?? 0) - (sales._sum.refundAmount ?? 0);
  const cogs = sales._sum.costTotal ?? 0;
  const spent = expenses._sum.amount ?? 0;
  const profit = netProfit({ revenue, cogs, expenses: spent });
  const rows = partners.map((pt) => ({ ...pt, capital: pt.investments.reduce((a, i) => a + i.amount, 0) }));
  const shares = profitShares(rows, model);
  const totalCapital = rows.reduce((a, r) => a + r.capital, 0);
  const history = rows.flatMap((r) => r.investments.map((i) => ({ ...i, partner: r.name }))).sort((a, b) => +b.date - +a.date);

  return (
    <>
      <PageHeader title="Partner equity & profit" description="Capital invested by each partner and how all-time net profit is split." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[["Total capital", p(totalCapital)], ["All-time revenue", p(revenue)], ["Costs + expenses", p(cogs + spent)], ["Net profit to split", p(profit)]].map(([l, v]) => (
          <Card key={l} className="p-5"><p className="text-xs text-muted">{l}</p><p className="mt-2 whitespace-nowrap text-lg font-medium tracking-tight xl:text-xl">{v}</p></Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title="Profit split"><SplitModelPicker model={model} /></CardHeader>
            <div className="divide-y divide-line">
              {rows.map((r) => {
                const pct = shares[r.id] ?? 0;
                return (
                  <div key={r.id} className="grid items-center gap-3 px-5 py-4 sm:grid-cols-[1fr_auto_auto]">
                    <div>
                      <p className="text-sm font-medium">{r.name}</p>
                      <p className="text-xs text-muted">Capital {p(r.capital)}{model === "CUSTOM" && `, custom ${r.splitPct}%`}</p>
                      <div className="mt-2 h-1.5 bg-sand"><div className="h-full bg-ink" style={{ width: `${pct}%` }} /></div>
                    </div>
                    <p className="text-sm text-muted sm:w-16 sm:text-right">{pct.toFixed(1)}%</p>
                    <p className={`text-sm font-medium sm:w-32 sm:text-right ${profit < 0 ? "text-wine" : ""}`}>{p(Math.round((profit * pct) / 100))}</p>
                  </div>
                );
              })}
              {rows.length === 0 && <p className="p-5 text-sm text-muted">Add a partner to start tracking equity.</p>}
            </div>
          </Card>
          <Card>
            <CardHeader title="Capital history" />
            <ul className="divide-y divide-line">
              {history.length === 0 && <li className="p-5 text-sm text-muted">No entries yet.</li>}
              {history.map((i) => (
                <li key={i.id} className="flex items-center gap-4 px-5 py-3 text-sm">
                  <span className="w-24 shrink-0 text-xs text-muted">{formatDate(i.date)}</span>
                  <span className="flex-1">{i.partner}<span className="block text-xs text-muted">{[i.source, i.notes].filter(Boolean).join(", ")}</span></span>
                  <span className={`font-medium ${i.amount < 0 ? "text-wine" : ""}`}>{i.amount > 0 ? "+" : ""}{p(i.amount)}</span>
                  <InvestmentDelete id={i.id} />
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <div className="space-y-4">
          <InvestmentForm partners={rows.map((r) => ({ id: r.id, name: r.name }))} />
          <PartnerForm partners={rows.map((r) => ({ id: r.id, name: r.name, email: r.email, splitPct: r.splitPct }))} />
        </div>
      </div>
    </>
  );
}
