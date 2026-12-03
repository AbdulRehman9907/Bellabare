import Link from "next/link";
import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { can, ROLE_LABEL } from "@/lib/permissions";
import { param, wholeNumber } from "@/lib/input";
import { Card, Empty, PageHeader, Td, Th } from "@/components/admin/ui";

export const metadata = { title: "Audit log" };

const PAGE = 50;

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  const me = await requirePage("audit");
  const sp = await searchParams;
  const q = param(sp.q, 60);
  const page = Math.max(1, wholeNumber(param(sp.page), 100_000) ?? 1);
  const where = {
    ...(q ? { OR: [{ action: { contains: q, mode: "insensitive" as const } }, { actorName: { contains: q, mode: "insensitive" as const } }, { target: { contains: q, mode: "insensitive" as const } }] } : {}),
    // Amounts in the ledger and partner pages are only for super admins, so their log entries are too
    ...(can(me.role, "ledger") ? {} : { NOT: ["account.", "expense.", "partner."].map((p) => ({ action: { startsWith: p } })) }),
  };
  const [logs, total] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE }),
    db.auditLog.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const link = (n: number) => `/admin/audit?${new URLSearchParams({ ...(q ? { q } : {}), page: String(n) })}`;

  return (
    <>
      <PageHeader title="Audit log" description="Every change made in the admin panel: who did it, what, and when. Entries can't be edited or deleted from the panel." />
      <Card className="overflow-hidden">
        <form className="flex gap-2 border-b border-line p-4">
          <input name="q" type="search" defaultValue={q} placeholder="Search action, person or item" className="field h-10 min-w-0 flex-1 md:h-9 md:w-72 md:flex-none" />
          <button className="btn-light h-10 shrink-0 px-4 md:h-9">Search</button>
        </form>
        {logs.length === 0 ? <Empty title="No entries" /> : (
          <>
          <ul className="divide-y divide-line md:hidden">
            {logs.map((l) => (
              <li key={l.id} className="px-4 py-3.5">
                <div className="flex items-baseline justify-between gap-3">
                  <code className="truncate rounded bg-sand px-1.5 py-0.5 text-xs">{l.action}</code>
                  <span className="shrink-0 text-xs text-muted">{l.createdAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
                </div>
                {l.target && <p className="mt-1.5 truncate text-sm">{l.target}</p>}
                <p className="mt-0.5 truncate text-xs text-muted">{l.actorName}, {ROLE_LABEL[l.actorRole] ?? l.actorRole}{l.details ? `: ${l.details}` : ""}</p>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b border-line"><tr><Th>When</Th><Th>Who</Th><Th>Action</Th><Th>Item</Th><Th>Details</Th></tr></thead>
              <tbody className="divide-y divide-line">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-paper">
                    <Td className="whitespace-nowrap text-xs text-muted">{l.createdAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</Td>
                    <Td>{l.actorName}<span className="block text-xs text-muted">{ROLE_LABEL[l.actorRole] ?? l.actorRole}</span></Td>
                    <Td><code className="rounded bg-sand px-1.5 py-0.5 text-xs">{l.action}</code></Td>
                    <Td className="max-w-[220px] truncate">{l.target}</Td>
                    <Td className="max-w-[260px] truncate text-muted">{l.details}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
        {pages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-sm md:px-5">
            <span className="text-muted">Page {page} of {pages}, {total} entries</span>
            <div className="flex gap-2">
              {page > 1 && <Link href={link(page - 1)} className="btn-light h-8 px-3">Previous</Link>}
              {page < pages && <Link href={link(page + 1)} className="btn-light h-8 px-3">Next</Link>}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
