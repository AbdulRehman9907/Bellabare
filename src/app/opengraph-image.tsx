import { readFile } from "fs/promises";
import path from "path";
import { ImageResponse } from "next/og";

// The picture shown when a Bellabare link is shared on WhatsApp, Facebook, X and so on
export const alt = "Bellabare: intimates, sleepwear and everyday basics";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const svg = await readFile(path.join(process.cwd(), "public", "logo-light.svg"));
  const logo = `data:image/svg+xml;base64,${svg.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#2b1a25", padding: "72px 80px" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} width={532} height={100} alt="" />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 60, color: "#f6f4f3", lineHeight: 1.1 }}>Made to be worn closest to you.</div>
          <div style={{ marginTop: 24, fontSize: 30, color: "#d9cfcd" }}>Bras, briefs, nightwear and everyday basics. Cash on delivery across Pakistan.</div>
        </div>
      </div>
    ),
    size,
  );
}
