import { readFile } from "fs/promises";
import path from "path";
import { ImageResponse } from "next/og";
import { cachedStorefront } from "@/lib/store-data";
import { DEFAULT_STOREFRONT } from "@/lib/settings";

// The picture shown when a link to the store is shared on WhatsApp, Facebook, X and so on.
// It uses the homepage headline and the description from Admin > Homepage, and is redrawn at most hourly.
export const alt = "Bellabare";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image() {
  const svg = await readFile(path.join(process.cwd(), "public", "logo-light.svg"));
  const logo = `data:image/svg+xml;base64,${svg.toString("base64")}`;
  let sf = DEFAULT_STOREFRONT;
  try {
    sf = await cachedStorefront();
  } catch {
    // Database unreachable: draw the default words
  }
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#2b1a25", padding: "72px 80px" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} width={555} height={100} alt="" />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 60, color: "#f6f4f3", lineHeight: 1.1 }}>{sf.hero.headline.slice(0, 90)}</div>
          <div style={{ marginTop: 24, fontSize: 30, color: "#d9cfcd" }}>{sf.text.siteDescription.slice(0, 160)}</div>
        </div>
      </div>
    ),
    size,
  );
}
