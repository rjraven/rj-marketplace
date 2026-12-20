import type { Metadata, Viewport } from "next";
import { Suspense } from "react";

import { SiteFooter } from "@/components/site-footer";
import { TestModeBanner } from "@/components/test-mode-banner";
import { TopBar } from "@/components/top-bar";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "RJ's Marketplace", template: "%s · RJ's Marketplace" },
  description: "Buy and sell around Cebu. A Facebook Marketplace-style app by RJ Raven Lariosa. Next.js + Supabase.",
};

export const viewport: Viewport = {
  themeColor: "#0866ff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col">
        <Suspense fallback={<div className="h-14 border-b bg-white" />}>
          <TopBar />
        </Suspense>
        <TestModeBanner />
        <div className="flex flex-1 flex-col">{children}</div>
        <SiteFooter />
      </body>
    </html>
  );
}
