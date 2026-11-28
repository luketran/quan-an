import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, Big_Shoulders, JetBrains_Mono } from "next/font/google";
import "./globals.css";

// Same type system as the TBSK site: condensed display, Be Vietnam Pro body, mono labels.
const body = Be_Vietnam_Pro({
  variable: "--font-app",
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
});
const display = Big_Shoulders({
  variable: "--font-display-face",
  subsets: ["vietnamese", "latin"],
  weight: "variable",
  axes: ["opsz"],
  adjustFontFallback: false,
});
const mono = JetBrains_Mono({
  variable: "--font-mono-face",
  subsets: ["vietnamese", "latin"],
  weight: ["500", "600"],
});

export const metadata: Metadata = {
  title: "Quản lý quán",
  description: "Gọi món, thanh toán và doanh thu cho quán ăn",
  appleWebApp: { capable: true, title: "Quán", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#07090b",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${body.variable} ${display.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full bg-night text-ink">{children}</body>
    </html>
  );
}
