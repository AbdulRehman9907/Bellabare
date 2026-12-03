import Link from "next/link";
import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { cn, formatDate, formatPrice } from "@/lib/utils";
import { param } from "@/lib/input";
import { Card, Empty, PageHeader, StatusBadge, Td, Th } from "@/components/admin/ui";
import { CustomerActive } from "@/components/admin/customer-active";

export const metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  await requirePage("customers");
  const sp = await searchParams;
  const settings = await getSettings();
  const tab = sp.tab === "subscribers" ? "subscribers" : "customers";
  const q = param(sp.q);
  const p = (n: number) => formatPrice(n, settings.currency);

  const [customers, accounts, subscribers, subCount, custCount] = await Promise.all([
    tab === "customers"
      ? db.customer.findMany({
          where: q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { email: { contains: q, mode: "insensitive" as const } }, { phone: { contains: q, mode: "insensitive" as const } }] } : {},
          include: { orders: { select: { total: true, refundAmount: true, status: true, createdAt: true }, orderBy: { createdAt: "desc" } } },
          take: 300,
        })
      : [],
    db.user.findMany({ where: { role: "CUSTOMER" }, select: { id: true, email: true, isActive: true, isVerified: true } }),
    tab === "subscribers" ? db.subscriber.findMany({ orderBy: { createdAt: "desc" } }) : [],
    db.subscriber.count(),
    db.customer.count(),
  ]);

  const rows = customers
    .map((c) => {
      const valid = c.orders.filter((o) => o.status !== "CANCELLED");
      return { ...c, spent: valid.reduce((s, o) => s + o.total - o.refundAmount, 0), count: c.orders.length, last: c.orders[0]?.createdAt, account: accounts.find((a) => a.email === c.email) };
    })
    .sort((a, b) => b.spent - a.spent);

  // Customer history panel (Aura's CustomerHistoryModal)
  const historyEmail = param(sp.email, 160).toLowerCase();
  const history = historyEmail
    ? await db.order.findMany({ where: { email: historyEmail }, orderBy: { createdAt: "desc" }, include: { _count: { select: { items: true } } } })
    : [];
  const historyCustomer = rows.find((r) => r.email === historyEmail);

  return (
    <>
      <PageHeader title="Customers" description="Everyone who has ordered, with lifetime value. Registered accounts can be deactivated." />
      <div className={cn("grid gap-4", historyEmail && "xl:grid-cols-[1fr_380px]")}>
        <Card className="min-w-0 overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-line p-4 md:flex-row md:items-center">
            <div className="flex gap-1">
              <Link href="/admin/customers" className={cn("rounded-full px-3 py-1.5 text-[13px]", tab === "customers" ? "bg-ink text-paper" : "text-muted hover:bg-sand")}>Customers <span className="opacity-60">{custCount}</span></Link>
              <Link href="/admin/customers?tab=subscribers" className={cn("rounded-full px-3 py-1.5 text-[13px]", tab === "subscribers" ? "bg-ink text-paper" : "text-muted hover:bg-sand")}>Newsletter <span className="opacity-60">{subCount}</span></Link>
            </div>
            {tab === "customers" && (
              <form className="flex gap-2 md:ml-auto">
                <input name="q" type="search" defaultValue={q} placeholder="Name, email or phone" className="field h-10 min-w-0 flex-1 md:h-9 md:w-60 md:flex-none" />
                <button className="btn-light h-10 shrink-0 px-4 md:h-9">Search</button>
              </form>
            )}
          </div>

          {tab === "customers" ? (
            rows.length === 0 ? <Empty title="No customers yet" /> : (
              <>
              <ul className="divide-y divide-line md:hidden">
                {rows.map((c) => (
                  <li key={c.id} className={cn("flex items-center gap-3 px-4 py-3.5", historyEmail === c.email && "bg-paper")}>
                    <Link href={`/admin/customers?email=${encodeURIComponent(c.email)}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sand text-xs font-medium">{c.name.split(" ").map((s) => s[0]).join("").slice(0, 2)}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{c.name}</span>
                        <span className="block truncate text-xs text-muted">{c.city}, {c.count} {c.count === 1 ? "order" : "orders"}, {p(c.spent)}</span>
                      </span>
                    </Link>
                    {c.account ? <CustomerActive id={c.account.id} active={c.account.isActive} /> : <span className="text-xs text-muted">Guest</span>}
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[760px] text-sm">
                  <thead className="border-b border-line"><tr><Th>Customer</Th><Th>City</Th><Th>Orders</Th><Th>Spent</Th><Th>Last order</Th><Th>Account</Th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((c) => (
                      <tr key={c.id} className={cn("hover:bg-paper", historyEmail === c.email && "bg-paper")}>
                        <Td>
                          <Link href={`/admin/customers?email=${encodeURIComponent(c.email)}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className="flex items-center gap-3">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sand text-xs font-medium">{c.name.split(" ").map((s) => s[0]).join("").slice(0, 2)}</span>
                            <span><span className="font-medium hover:underline">{c.name}</span><span className="block text-xs text-muted">{c.email}, {c.phone}</span></span>
                          </Link>
                        </Td>
                        <Td className="text-muted">{c.city}</Td>
                        <Td>{c.count}</Td>
                        <Td className="whitespace-nowrap font-medium">{p(c.spent)}</Td>
                        <Td className="text-muted">{c.last ? formatDate(c.last) : "—"}</Td>
                        <Td>{c.account ? <CustomerActive id={c.account.id} active={c.account.isActive} /> : <span className="text-xs text-muted">Guest</span>}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )
          ) : subscribers.length === 0 ? <Empty title="No subscribers yet" /> : (
            <table className="w-full text-sm">
              <thead className="border-b border-line"><tr><Th>Email</Th><Th>Joined</Th></tr></thead>
              <tbody className="divide-y divide-line">{subscribers.map((s) => <tr key={s.id}><Td>{s.email}</Td><Td className="text-muted">{formatDate(s.createdAt)}</Td></tr>)}</tbody>
            </table>
          )}
        </Card>

        {historyEmail && (
          <Card className="h-fit">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <p className="text-sm font-medium">{historyCustomer?.name ?? historyEmail}</p>
                <p className="text-xs text-muted">{history.length} orders, {p(historyCustomer?.spent ?? 0)} lifetime</p>
              </div>
              <Link href={`/admin/customers${q ? `?q=${encodeURIComponent(q)}` : ""}`} className="text-xs text-muted hover:text-ink">Close</Link>
            </div>
            <ul className="divide-y divide-line">
              {history.map((o) => (
                <li key={o.id}>
                  <Link href={`/admin/orders/${o.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-paper">
                    <span><span className="font-medium">BB-{o.number}</span><span className="block text-xs text-muted">{formatDate(o.createdAt)}, {o._count.items} items</span></span>
                    <span className="text-right"><span className="block">{p(o.total)}</span><StatusBadge status={o.status} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
