import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { APP_NAME } from "@/config/brand";
import "./globals.css";

const inter = localFont({
  src: [
    { path: "../assets/fonts/web/Inter-Medium.woff2", weight: "500", style: "normal" },
    { path: "../assets/fonts/web/Inter-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-inter",
  display: "swap",
});

const bricolage = localFont({
  src: [{ path: "../assets/fonts/web/BricolageCond-ExtraBold.woff2", weight: "800", style: "normal" }],
  variable: "--font-bricolage",
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
const DESCRIPTION = "Your year of sleep, strain and recovery as eleven shareable story cards.";
// The default share image is the demo summary card (synthetic data only).
const OG_IMAGE = { url: "/api/card/summary?demo=steady&size=og", width: 1200, height: 630, alt: `${APP_NAME}: the year in six numbers (demo data)` };

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: DESCRIPTION,
  openGraph: { title: APP_NAME, description: DESCRIPTION, type: "website", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: APP_NAME, description: DESCRIPTION, images: [OG_IMAGE.url] },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#121212",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${bricolage.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
