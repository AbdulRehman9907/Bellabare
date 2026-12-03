import type { Metadata } from "next";
import { Bodoni_Moda, Hanken_Grotesk } from "next/font/google";
import { KeepTyped } from "@/components/keep-typed";
import "./globals.css";

const hanken = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-hanken" });
const bodoni = Bodoni_Moda({ subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"], variable: "--font-bodoni" });

export const metadata: Metadata = {
  title: { default: "Bellabare: intimates, sleepwear and everyday basics", template: "%s | Bellabare" },
  description: "Bras, briefs, nightwear, loungewear and everyday basics. Made to be worn closest to you.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${hanken.variable} ${bodoni.variable}`}>
      <body className="min-h-screen font-sans">{children}<KeepTyped /></body>
    </html>
  );
}
