import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { APP_NAME } from "@/config/brand";
import "./globals.css";

const inter = localFont({
  src: [
    { path: "../assets/fonts/Inter-Medium.ttf", weight: "500", style: "normal" },
    { path: "../assets/fonts/Inter-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-inter",
  display: "swap",
});

const bricolage = localFont({
  src: [{ path: "../assets/fonts/BricolageCond-ExtraBold.ttf", weight: "800", style: "normal" }],
  variable: "--font-bricolage",
  display: "swap",
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: "Your year of WHOOP data as a set of shareable story cards.",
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
