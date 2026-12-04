import { getSettings } from "@/lib/settings";
import { fillIn, getPages, tableRows } from "@/lib/pages";

export const metadata = { title: "Size guide", description: "Simple measuring guide and size charts." };

function Table({ rows }: { rows: string[][] }) {
  const [head, ...body] = rows;
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-white">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="border-b border-line bg-sand/60 text-left">
            {head.map((h, i) => <th key={i} className="px-4 py-3 font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {body.map((r, n) => (
            <tr key={n}>{r.map((c, i) => <td key={i} className={`px-4 py-3 ${i === 0 ? "font-medium" : "text-muted"}`}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// The words and tables are edited under Admin > Pages > Size guide
export default async function SizeGuide() {
  const [{ sizeGuide: g }, s] = await Promise.all([getPages(), getSettings()]);
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 md:px-8">
      <h1 className="font-serif text-5xl md:text-6xl">{g.title}</h1>
      {g.intro && <p className="mt-4 max-w-xl whitespace-pre-line text-[15px] text-muted">{fillIn(g.intro, s)}</p>}
      {g.sections.map((x, i) => {
        const rows = tableRows(x.table);
        return (
          <section key={i} className="mt-12">
            {x.title && <h2 className="font-serif text-3xl">{x.title}</h2>}
            {x.text && <p className="mt-4 max-w-2xl whitespace-pre-line text-sm leading-relaxed text-muted">{fillIn(x.text, s)}</p>}
            {rows.length > 0 && <div className="mt-6"><Table rows={rows} /></div>}
          </section>
        );
      })}
    </div>
  );
}
