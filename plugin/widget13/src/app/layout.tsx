import type { Metadata } from "next";
// Geist bundled from npm (no Google Fonts download at build time); sets --font-geist-sans/-mono
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "Barometer calibration",
  description: "Sea level station barometer readings",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
