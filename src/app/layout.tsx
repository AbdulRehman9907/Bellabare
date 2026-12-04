import type { Metadata } from "next";
import { Bodoni_Moda, Hanken_Grotesk } from "next/font/google";
import { KeepTyped } from "@/components/keep-typed";
import { Analytics } from "@/components/analytics";
import { cachedSettings, cachedStorefront } from "@/lib/store-data";
import { homeText } from "@/lib/home-text";
import "./globals.css";

const hanken = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-hanken" });
const bodoni = Bodoni_Moda({ subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"], variable: "--font-bodoni" });

// Store name from Settings, tagline and description from Admin > Homepage > Google and sharing
export async function generateMetadata(): Promise<Metadata> {
  let name = "Bellabare";
  let text = homeText();
  try {
    const [s, sf] = await Promise.all([cachedSettings(), cachedStorefront()]);
    name = s.storeName || name;
    text = sf.text;
  } catch {
    // The database is unreachable: the defaults above still give every page a title
  }
  return {
    metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"),
    title: { default: `${name}: ${text.siteTagline}`, template: `%s | ${name}` },
    description: text.siteDescription,
    openGraph: { siteName: name, type: "website", locale: "en_PK", description: text.siteDescription },
    twitter: { card: "summary_large_image" },
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${hanken.variable} ${bodoni.variable}`}>
      <body className="min-h-screen font-sans">{children}<KeepTyped /><Analytics /></body>
    </html>
  );
}
