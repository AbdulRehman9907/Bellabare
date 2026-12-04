export const metadata = { title: "Size guide", description: "Find your bra and clothing size with Bellabare's simple measuring guide and size charts." };

const bra = [
  ["30", "63–67", "B 79–81", "C 81–83", "D 83–85"],
  ["32", "68–72", "B 84–86", "C 86–88", "D 88–90"],
  ["34", "73–77", "B 89–91", "C 91–93", "D 93–95"],
  ["36", "78–82", "B 94–96", "C 96–98", "D 98–100"],
  ["38", "83–87", "B 99–101", "C 101–103", "D 103–105"],
  ["40", "88–92", "B 104–106", "C 106–108", "D 108–110"],
];
const apparel = [
  ["XS", "6", "78–82", "60–64", "86–90"],
  ["S", "8", "83–87", "65–69", "91–95"],
  ["M", "10", "88–92", "70–74", "96–100"],
  ["L", "12", "93–97", "75–79", "101–105"],
  ["XL", "14", "98–103", "80–85", "106–111"],
  ["XXL", "16", "104–109", "86–91", "112–117"],
];

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-white">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="border-b border-line bg-sand/60 text-left">
            {head.map((h) => <th key={h} className="label px-4 py-3 font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r[0]}>{r.map((c, i) => <td key={i} className={`px-4 py-3 ${i === 0 ? "font-medium" : "text-muted"}`}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function SizeGuide() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 md:px-8">
      <h1 className="font-serif text-5xl md:text-6xl">Size guide</h1>
      <p className="mt-4 max-w-xl text-[15px] text-muted">All measurements are in centimetres. Measure over your body, not over clothing, keeping the tape level and snug.</p>

      <section className="mt-12">
        <h2 className="font-serif text-3xl">Bras</h2>
        <ol className="mt-4 grid gap-4 text-sm text-muted sm:grid-cols-2">
          <li className="border-l-2 border-wine pl-4"><strong className="text-ink">Underbust.</strong> Measure around your ribcage directly under the bust. This gives your band size.</li>
          <li className="border-l-2 border-wine pl-4"><strong className="text-ink">Bust.</strong> Measure around the fullest part of your bust. Find the cup in your band&apos;s row.</li>
        </ol>
        <div className="mt-6"><Table head={["Band", "Underbust", "Cup B", "Cup C", "Cup D"]} rows={bra} /></div>
      </section>

      <section className="mt-14">
        <h2 className="font-serif text-3xl">Briefs, nightwear & loungewear</h2>
        <div className="mt-6"><Table head={["Size", "UK", "Bust", "Waist", "Hips"]} rows={apparel} /></div>
      </section>
    </div>
  );
}
