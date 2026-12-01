// Flat illustrated product placeholders, used by seed data until real photos are uploaded.
// /ph/bra?bg=E9DED2&fg=B7896F

const shapes: Record<string, string> = {
  bra: `
    <path d="M196 330 L226 190" class="s"/><path d="M404 330 L374 190" class="s"/>
    <path d="M140 430 Q150 300 292 322 L300 430 Z" class="g"/>
    <path d="M460 430 Q450 300 308 322 L300 430 Z" class="g"/>
    <rect x="130" y="428" width="340" height="40" rx="6" class="g d"/>`,
  brief: `
    <rect x="150" y="270" width="300" height="34" rx="6" class="g d"/>
    <path d="M152 304 L448 304 L440 360 Q360 384 334 510 L266 510 Q240 384 160 360 Z" class="g"/>`,
  tee: `
    <path d="M200 220 L262 196 Q300 244 338 196 L400 220 L482 300 L432 346 L402 314 L402 572 L198 572 L198 314 L168 346 L118 300 Z" class="g"/>`,
  lounge: `
    <rect x="206" y="160" width="188" height="30" rx="6" class="g d"/>
    <path d="M206 190 L394 190 L424 612 L334 612 L300 320 L266 612 L176 612 Z" class="g"/>`,
  sock: `
    <rect x="256" y="150" width="88" height="40" rx="6" class="g d"/>
    <path d="M256 190 L344 190 L344 420 Q344 468 384 496 L442 534 Q474 566 444 600 Q420 622 378 600 L282 544 Q248 520 256 470 Z" class="g"/>`,
  robe: `
    <path d="M220 168 L300 236 L380 168 L462 240 L420 302 L412 610 L188 610 L180 302 L138 240 Z" class="g"/>
    <path d="M300 236 L262 610" class="s"/>
    <rect x="182" y="380" width="236" height="22" rx="4" class="g d"/>`,
  slip: `
    <path d="M222 300 L246 170" class="s"/><path d="M378 300 L354 170" class="s"/>
    <path d="M210 300 Q300 344 390 300 L428 612 L172 612 Z" class="g"/>`,
  boxer: `
    <rect x="166" y="232" width="268" height="34" rx="6" class="g d"/>
    <path d="M168 266 L432 266 L452 528 L322 528 L300 420 L278 528 L148 528 Z" class="g"/>`,
  set: `
    <path d="M150 250 Q160 150 292 168 L300 250 Z" class="g"/>
    <path d="M450 250 Q440 150 308 168 L300 250 Z" class="g"/>
    <rect x="142" y="248" width="316" height="30" rx="6" class="g d"/>
    <rect x="170" y="380" width="260" height="30" rx="6" class="g d"/>
    <path d="M172 410 L428 410 L420 460 Q352 480 330 590 L270 590 Q248 480 180 460 Z" class="g"/>`,
};

function hex(v: string | null, fallback: string) {
  return v && /^[0-9a-fA-F]{6}$/.test(v) ? `#${v}` : fallback;
}

export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const url = new URL(req.url);
  const bg = hex(url.searchParams.get("bg"), "#EDE6DC");
  const fg = hex(url.searchParams.get("fg"), "#B9A089");
  const body = shapes[kind] ?? shapes.tee;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 750" preserveAspectRatio="xMidYMid slice">
  <style>.g{fill:${fg}} .d{filter:brightness(.88)} .s{stroke:${fg};stroke-width:10;stroke-linecap:round;fill:none}</style>
  <rect width="600" height="750" fill="${bg}"/>
  <g transform="translate(0 40)">${body}</g>
</svg>`;

  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
