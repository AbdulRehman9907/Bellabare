import Link from "next/link";
import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { cn, formatDate } from "@/lib/utils";
import { Card, Empty, PageHeader } from "@/components/admin/ui";
import { SupportThread } from "@/components/admin/support-thread";

export const metadata = { title: "Support" };

const STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;
const LABEL: Record<string, string> = { OPEN: "Open", IN_PROGRESS: "In progress", RESOLVED: "Resolved", CLOSED: "Closed" };

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ status?: string; id?: string }> }) {
  await requirePage("support");
  const sp = await searchParams;
  const status = STATUSES.includes(sp.status as (typeof STATUSES)[number]) ? sp.status : undefined;
  const [messages, counts] = await Promise.all([
    db.supportMessage.findMany({ where: status ? { status } : {}, orderBy: { createdAt: "desc" }, include: { notes: { orderBy: { createdAt: "asc" } } }, take: 200 }),
    db.supportMessage.groupBy({ by: ["status"], _count: true }),
  ]);
  const selected = messages.find((m) => m.id === sp.id) ?? messages[0];
  const count = (s?: string) => (s ? counts.find((c) => c.status === s)?._count ?? 0 : counts.reduce((a, c) => a + c._count, 0));
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    Object.entries({ status, ...patch }).forEach(([k, v]) => v && p.set(k, v));
    return `/admin/support?${p}`;
  };

  return (
    <>
      <PageHeader title="Support inbox" description="Messages from the contact form. Reply to customers, add internal notes and track progress." />
      <div className="no-scrollbar -mx-4 mb-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0">
        {[undefined, ...STATUSES].map((s) => (
          <Link key={s ?? "all"} href={qs({ status: s, id: undefined })} className={cn("shrink-0 rounded-full px-3 py-1.5 text-[13px]", status === s ? "bg-ink text-paper" : "text-muted hover:bg-sand hover:text-ink")}>
            {s ? LABEL[s] : "All"} <span className="opacity-60">{count(s)}</span>
          </Link>
        ))}
      </div>
      {messages.length === 0 ? (
        <Card><Empty title="Inbox zero">No messages here.</Empty></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
          <Card className="max-h-[60vh] min-w-0 overflow-y-auto lg:max-h-[75vh]">
            <ul className="divide-y divide-line">
              {messages.map((m) => (
                <li key={m.id}>
                  <Link href={qs({ id: m.id })} className={cn("block px-4 py-3.5 hover:bg-paper", selected?.id === m.id && "bg-paper shadow-[inset_2px_0_0_var(--color-ink)]")}>
                    <div className="flex items-center justify-between gap-2">
                      <p className={cn("truncate text-sm", m.status === "OPEN" && "font-semibold")}>{m.name}</p>
                      <span className="shrink-0 text-[11px] text-muted">{formatDate(m.createdAt)}</span>
                    </div>
                    <p className="truncate text-sm">{m.subject}</p>
                    <p className="truncate text-xs text-muted">{m.message}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          {selected && (
            <SupportThread
              key={selected.id}
              msg={{
                id: selected.id, name: selected.name, email: selected.email, phone: selected.phone, subject: selected.subject, message: selected.message,
                orderRef: selected.orderRef, status: selected.status, createdAt: selected.createdAt.toISOString(),
                notes: selected.notes.map((n) => ({ id: n.id, author: n.author, note: n.note, isReply: n.isReply, createdAt: n.createdAt.toISOString() })),
              }}
            />
          )}
        </div>
      )}
    </>
  );
}
