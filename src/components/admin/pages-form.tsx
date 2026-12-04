"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { ChevronDown, ChevronUp, ExternalLink, Plus, X } from "lucide-react";
import { savePages } from "@/app/admin/ops-actions";
import { LIMITS, PLACEHOLDERS, POLICY_KEYS, type Pages, type PolicyKey } from "@/lib/pages";
import { cn } from "@/lib/utils";
import { useToast } from "../toast";

type Tab = "help" | "sizeGuide" | PolicyKey;
const PUBLIC_URL: Record<Tab, string> = { help: "/support", sizeGuide: "/size-guide", shipping: "/policies/shipping", returns: "/policies/returns", privacy: "/policies/privacy", terms: "/policies/terms" };

function Box({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-white">
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-sm font-medium">{title}</h2>
        {desc && <p className="mt-0.5 text-xs text-muted">{desc}</p>}
      </div>
      <div className="space-y-4 p-5">{children}</div>
    </section>
  );
}

function Label({ text, hint, children }: { text: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium">{text}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

/** Up, down and remove buttons for one item in a list */
function RowTools({ i, count, onMove, onRemove, what }: { i: number; count: number; onMove: (from: number, to: number) => void; onRemove: () => void; what: string }) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button type="button" disabled={i === 0} onClick={() => onMove(i, i - 1)} aria-label={`Move ${what} up`} className="p-1.5 text-muted hover:text-ink disabled:opacity-30"><ChevronUp size={16} /></button>
      <button type="button" disabled={i === count - 1} onClick={() => onMove(i, i + 1)} aria-label={`Move ${what} down`} className="p-1.5 text-muted hover:text-ink disabled:opacity-30"><ChevronDown size={16} /></button>
      <button type="button" onClick={onRemove} aria-label={`Remove ${what}`} className="p-1.5 text-muted hover:text-wine"><X size={16} /></button>
    </div>
  );
}

const moved = <T,>(list: T[], from: number, to: number) => {
  const n = [...list];
  [n[from], n[to]] = [n[to], n[from]];
  return n;
};

export function PagesForm({ initial }: { initial: Pages }) {
  const [pages, setPages] = useState(initial);
  const [tab, setTab] = useState<Tab>("help");
  const [state, action, pending] = useActionState(savePages, null);
  const { toast } = useToast();

  useEffect(() => {
    if (state?.ok) toast(state.message ?? "Saved");
    if (state?.error) toast(state.error, { tone: "error" });
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const help = pages.help;
  const setHelp = (patch: Partial<Pages["help"]>) => setPages((p) => ({ ...p, help: { ...p.help, ...patch } }));
  const setPolicy = (k: PolicyKey, patch: Partial<Pages["policies"][PolicyKey]>) =>
    setPages((p) => ({ ...p, policies: { ...p.policies, [k]: { ...p.policies[k], ...patch } } }));

  const guide = pages.sizeGuide;
  const setGuide = (patch: Partial<Pages["sizeGuide"]>) => setPages((p) => ({ ...p, sizeGuide: { ...p.sizeGuide, ...patch } }));
  const tabs: [Tab, string][] = [["help", "Help & contact"], ["sizeGuide", guide.title || "Size guide"], ...POLICY_KEYS.map((k) => [k, pages.policies[k].title || k] as [Tab, string])];
  const placeholderHint = (
    <p className="text-xs leading-relaxed text-muted">
      Words in curly brackets are filled in from Settings, so they stay up to date:{" "}
      {PLACEHOLDERS.map(([code, what], i) => <span key={code}>{i > 0 && ", "}<code className="rounded bg-sand px-1">{code}</code> {what}</span>)}.
    </p>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData();
        data.set("pages", JSON.stringify(pages));
        startTransition(() => action(data));
      }}
      className="space-y-4 pb-40 lg:pb-24"
    >
      <div className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0">
        {tabs.map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-[13px]", tab === k ? "bg-ink text-paper" : "border border-line bg-white text-muted hover:text-ink")}>
            {label}
          </button>
        ))}
      </div>

      {tab === "help" ? (
        <>
          <Box title="Top of the page" desc="Your email, phone and address come from Settings.">
            <Label text="Heading"><input value={help.title} maxLength={LIMITS.title} onChange={(e) => setHelp({ title: e.target.value })} className="field" /></Label>
            <Label text="Short intro" hint="Optional. Shown under the heading.">
              <textarea rows={2} value={help.intro} maxLength={LIMITS.intro} onChange={(e) => setHelp({ intro: e.target.value })} className="field" />
            </Label>
            <Label text="Opening hours" hint="Shown after your phone number. Leave empty to hide."><input value={help.hours} maxLength={LIMITS.hours} onChange={(e) => setHelp({ hours: e.target.value })} className="field" /></Label>
          </Box>

          <Box title="Quick links" desc="Round buttons under your contact details. Use a page on your store, like /track, or a full address starting with https://.">
            {help.links.map((l, i) => (
              <div key={i} className="flex items-start gap-2">
                <div className="grid flex-1 gap-2 sm:grid-cols-2">
                  <input value={l.label} maxLength={LIMITS.label} placeholder="Button text" onChange={(e) => setHelp({ links: help.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} className="field" />
                  <input value={l.href} maxLength={LIMITS.href} placeholder="/track" onChange={(e) => setHelp({ links: help.links.map((x, j) => (j === i ? { ...x, href: e.target.value } : x)) })} className="field" />
                </div>
                <RowTools i={i} count={help.links.length} what="link" onMove={(a, b) => setHelp({ links: moved(help.links, a, b) })} onRemove={() => setHelp({ links: help.links.filter((_, j) => j !== i) })} />
              </div>
            ))}
            {help.links.length < LIMITS.links && (
              <button type="button" onClick={() => setHelp({ links: [...help.links, { label: "", href: "/" }] })} className="flex items-center gap-1 text-sm hover:text-wine"><Plus size={14} /> Add link</button>
            )}
          </Box>

          <Box title="Questions and answers" desc="Shoppers tap a question to see the answer. Remove them all to hide this part.">
            <Label text="Heading"><input value={help.faqTitle} maxLength={LIMITS.title} onChange={(e) => setHelp({ faqTitle: e.target.value })} className="field" /></Label>
            {help.faq.map((f, i) => (
              <div key={i} className="rounded-md border border-line p-3">
                <div className="flex items-start gap-2">
                  <div className="flex-1 space-y-2">
                    <input value={f.q} maxLength={LIMITS.q} placeholder="Question" onChange={(e) => setHelp({ faq: help.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} className="field font-medium" />
                    <textarea rows={3} value={f.a} maxLength={LIMITS.a} placeholder="Answer" onChange={(e) => setHelp({ faq: help.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} className="field" />
                  </div>
                  <RowTools i={i} count={help.faq.length} what="question" onMove={(a, b) => setHelp({ faq: moved(help.faq, a, b) })} onRemove={() => setHelp({ faq: help.faq.filter((_, j) => j !== i) })} />
                </div>
              </div>
            ))}
            {help.faq.length < LIMITS.items && (
              <button type="button" onClick={() => setHelp({ faq: [...help.faq, { q: "", a: "" }] })} className="flex items-center gap-1 text-sm hover:text-wine"><Plus size={14} /> Add question</button>
            )}
            {placeholderHint}
          </Box>

          <Box title="Message topics" desc="The choices in the Topic list on the message form. The last one is used if something odd is sent.">
            {help.topics.map((t, i) => (
              <div key={i} className="flex items-center gap-2">
                <input value={t} maxLength={LIMITS.topic} onChange={(e) => setHelp({ topics: help.topics.map((x, j) => (j === i ? e.target.value : x)) })} className="field flex-1" />
                <RowTools i={i} count={help.topics.length} what="topic" onMove={(a, b) => setHelp({ topics: moved(help.topics, a, b) })} onRemove={() => setHelp({ topics: help.topics.filter((_, j) => j !== i) })} />
              </div>
            ))}
            {help.topics.length < LIMITS.topics && (
              <button type="button" onClick={() => setHelp({ topics: [...help.topics, ""] })} className="flex items-center gap-1 text-sm hover:text-wine"><Plus size={14} /> Add topic</button>
            )}
          </Box>
        </>
      ) : tab === "sizeGuide" ? (
        <Box title="Size guide" desc="Each part can have a heading, some text and a table. Remove every part you don't need.">
          <Label text="Page title"><input value={guide.title} maxLength={LIMITS.title} onChange={(e) => setGuide({ title: e.target.value })} className="field" /></Label>
          <Label text="Intro" hint="Optional. Shown under the title.">
            <textarea rows={2} value={guide.intro} maxLength={LIMITS.intro} onChange={(e) => setGuide({ intro: e.target.value })} className="field" />
          </Label>
          {guide.sections.map((x, i) => (
            <div key={i} className="rounded-md border border-line p-3">
              <div className="flex items-start gap-2">
                <div className="flex-1 space-y-2">
                  <input value={x.title} maxLength={LIMITS.sectionTitle} placeholder="Heading, like Suit measurements" onChange={(e) => setGuide({ sections: guide.sections.map((y, j) => (j === i ? { ...y, title: e.target.value } : y)) })} className="field font-medium" />
                  <textarea rows={3} value={x.text} maxLength={LIMITS.text} placeholder="Text (optional)" onChange={(e) => setGuide({ sections: guide.sections.map((y, j) => (j === i ? { ...y, text: e.target.value } : y)) })} className="field" />
                  <Label text="Table (optional)" hint="One row per line. Split the boxes with |. The first line is the header, like: Size | Chest | Length">
                    <textarea rows={5} value={x.table} maxLength={LIMITS.table} onChange={(e) => setGuide({ sections: guide.sections.map((y, j) => (j === i ? { ...y, table: e.target.value } : y)) })} className="field font-mono text-[13px]" />
                  </Label>
                </div>
                <RowTools i={i} count={guide.sections.length} what="part" onMove={(a, b) => setGuide({ sections: moved(guide.sections, a, b) })} onRemove={() => setGuide({ sections: guide.sections.filter((_, j) => j !== i) })} />
              </div>
            </div>
          ))}
          {guide.sections.length < LIMITS.items && (
            <button type="button" onClick={() => setGuide({ sections: [...guide.sections, { title: "", text: "", table: "" }] })} className="flex items-center gap-1 text-sm hover:text-wine"><Plus size={14} /> Add part</button>
          )}
        </Box>
      ) : (
        (() => {
          const k = tab;
          const p = pages.policies[k];
          return (
            <Box title="Page" desc="Each part has a short title on the left and the text on the right.">
              <Label text="Page title" hint="Also used for the link to this page."><input value={p.title} maxLength={LIMITS.title} onChange={(e) => setPolicy(k, { title: e.target.value })} className="field" /></Label>
              {p.sections.map((x, i) => (
                <div key={i} className="rounded-md border border-line p-3">
                  <div className="flex items-start gap-2">
                    <div className="flex-1 space-y-2">
                      <input value={x.title} maxLength={LIMITS.sectionTitle} placeholder="Part title, like Delivery times" onChange={(e) => setPolicy(k, { sections: p.sections.map((y, j) => (j === i ? { ...y, title: e.target.value } : y)) })} className="field font-medium" />
                      <textarea rows={4} value={x.text} maxLength={LIMITS.text} placeholder="Text" onChange={(e) => setPolicy(k, { sections: p.sections.map((y, j) => (j === i ? { ...y, text: e.target.value } : y)) })} className="field" />
                    </div>
                    <RowTools i={i} count={p.sections.length} what="part" onMove={(a, b) => setPolicy(k, { sections: moved(p.sections, a, b) })} onRemove={() => setPolicy(k, { sections: p.sections.filter((_, j) => j !== i) })} />
                  </div>
                </div>
              ))}
              {p.sections.length < LIMITS.items && (
                <button type="button" onClick={() => setPolicy(k, { sections: [...p.sections, { title: "", text: "" }] })} className="flex items-center gap-1 text-sm hover:text-wine"><Plus size={14} /> Add part</button>
              )}
              {placeholderHint}
            </Box>
          );
        })()
      )}

      <div className="fixed inset-x-0 bottom-[calc(62px+env(safe-area-inset-bottom))] z-20 border-t border-line bg-white/95 backdrop-blur lg:bottom-0 lg:left-60">
        <div className="mx-auto flex max-w-[1280px] items-center justify-end gap-3 px-4 py-3 md:px-8">
          <a href={PUBLIC_URL[tab]} target="_blank" className="btn-light h-10 px-4"><ExternalLink size={14} /> View page</a>
          <button disabled={pending} className="btn-dark h-10">{pending ? "Publishing…" : "Publish changes"}</button>
        </div>
      </div>
    </form>
  );
}
