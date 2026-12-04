import type { Metadata } from "next";
import { Bodoni_Moda, Hanken_Grotesk } from "next/font/google";
import { KeepTyped } from "@/components/keep-typed";
import { Analytics } from "@/components/analytics";
import "./globals.css";

const hanken = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-hanken" });
const bodoni = Bodoni_Moda({ subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"], variable: "--font-bodoni" });

const description = "Bras, briefs, nightwear, loungewear and everyday basics. Made to be worn closest to you. Cash on delivery across Pakistan.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"),
  title: { default: "Bellabare: intimates, sleepwear and everyday basics", template: "%s | Bellabare" },
  description,
  openGraph: { siteName: "Bellabare", type: "website", locale: "en_PK", description },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${hanken.variable} ${bodoni.variable}`}>
      <body className="min-h-screen font-sans">{children}<KeepTyped /><Analytics /></body>
    </html>
  );
}
