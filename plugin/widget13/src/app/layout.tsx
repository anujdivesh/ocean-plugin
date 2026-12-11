import type { Metadata } from "next";
// Geist bundled from npm (no Google Fonts download at build time); sets --font-geist-sans/-mono
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

// Sub-path the app is served under (e.g. "/widget13"); empty when served at "/".
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: "Barometer calibration",
  description: "Sea level station barometer readings",
  icons: {
    icon: [
      { url: `${BASE_PATH}/favicon.ico`, sizes: "48x48" },
      { url: `${BASE_PATH}/icon.png`, type: "image/png", sizes: "512x512" },
    ],
    apple: `${BASE_PATH}/apple-icon.png`,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
