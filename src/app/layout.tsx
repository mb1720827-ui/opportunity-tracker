import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, Ojuju } from "next/font/google";
import "./globals.css";

// Ojuju: a display face with West African roots. The naira sign is in latin-ext.
const ojuju = Ojuju({ variable: "--font-ojuju", subsets: ["latin", "latin-ext"] });
const hanken = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: "Opportunity Tracker",
  description: "Watches the news for what you hold, and explains what it could mean.",
};

export const viewport: Viewport = { themeColor: "#1d2460", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${ojuju.variable} ${hanken.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
