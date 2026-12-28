import { ClerkProvider } from "@clerk/nextjs";
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";

import { ColorSchemeScript } from "@mantine/core";
import { UiProvider } from "@/components/preferences/UiProvider";
import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "@fontsource-variable/dm-sans";

import "./globals.css";
import { PreferencesProvider } from "@/components/preferences/PreferencesProvider";
import { MobileViewportRuntime } from "@/components/shared/MobileViewportRuntime";
import { clerkAppearance, clerkLocalization } from "@/lib/clerkAppearance";
import { PwaRuntime } from "@/components/shared/PwaRuntime";


const preferenceBootstrap = `(function(){try{var root=document.documentElement;var saved=JSON.parse(localStorage.getItem("bearvault-preferences")||"{}");var choice=["light","dark","system"].includes(saved.theme)?saved.theme:"system";var theme=choice==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":choice==="dark"?"dark":"light";root.dataset.theme=theme;root.dataset.atmosphere=["live","still","off"].includes(saved.atmosphere)?saved.atmosphere:"live";root.style.colorScheme=theme;delete root.dataset.palette;delete root.dataset.density;delete root.dataset.motion;}catch(e){var dark=window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.dataset.theme=dark?"dark":"light";document.documentElement.style.colorScheme=dark?"dark":"light";}})();`;

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://baervault.com";
const description =
  "Plan your day, track daily habits, share groceries and manage your household budget with BaerVault.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "BaerVault • Daily planner and household budget", template: "%s | BaerVault" },
  description,
  applicationName: "BaerVault",
  keywords: [
    "household budgeting app",
    "shared finance app",
    "family budget planner",
    "net worth tracker",
    "budgeting for couples",
    "personal finance dashboard",
  ],
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "BaerVault" },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: "/icon.png", type: "image/png", sizes: "512x512" }],
    apple: [{ url: "/apple-icon.png", type: "image/png", sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "BaerVault",
    title: "BaerVault • Daily planner and household budget",
    description,
    images: [{ url: "/icon.png", width: 512, height: 512, alt: "BaerVault" }],
  },
  twitter: {
    card: "summary",
    title: "BaerVault • Daily planner and household budget",
    description,
    images: ["/icon.png"],
  },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#e8d9ca",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <ColorSchemeScript defaultColorScheme="auto" />
      </head>
      <body>
        <Script id="bearvault-preferences" strategy="beforeInteractive">
          {preferenceBootstrap}
        </Script>
        <MobileViewportRuntime />
        <PwaRuntime />
        <ClerkProvider appearance={clerkAppearance} localization={clerkLocalization}>
          <UiProvider><PreferencesProvider>{children}</PreferencesProvider></UiProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}

