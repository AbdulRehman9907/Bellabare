import Link from "next/link";
import { notFound } from "next/navigation";
import { getSettings } from "@/lib/settings";
import { fillIn, getPages, POLICY_KEYS, type PolicyKey } from "@/lib/pages";

// Delivery, returns, privacy and terms: the words are edited under Admin > Pages
const isKey = (slug: string): slug is PolicyKey => (POLICY_KEYS as readonly string[]).includes(slug);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isKey(slug)) return {};
  return { title: (await getPages()).policies[slug].title };
}

export default async function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isKey(slug)) notFound();
  const [pages, s] = await Promise.all([getPages(), getSettings()]);
  const p = pages.policies[slug];
  return (
    <div className="mx-auto grid max-w-[1100px] gap-12 px-4 py-14 md:grid-cols-[200px_1fr] md:px-8">
      <nav className="flex gap-4 overflow-x-auto text-sm md:flex-col md:gap-2">
        {POLICY_KEYS.map((k) => (
          <Link key={k} href={`/policies/${k}`} className={k === slug ? "shrink-0 font-medium" : "shrink-0 text-muted hover:text-ink"}>{pages.policies[k].title}</Link>
        ))}
      </nav>
      <div>
        <h1 className="font-serif text-5xl md:text-6xl">{p.title}</h1>
        {p.sections.length > 0 && (
          <div className="mt-10 divide-y divide-line border-y border-line">
            {p.sections.map((x, i) => (
              <div key={i} className="grid gap-2 py-6 md:grid-cols-[200px_1fr]">
                <p className="font-medium">{x.title}</p>
                <p className="whitespace-pre-line text-[15px] leading-relaxed text-muted">{fillIn(x.text, s)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
