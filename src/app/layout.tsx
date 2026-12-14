import type { Metadata } from "next";
import { Chakra_Petch, JetBrains_Mono, Inter } from "next/font/google";
import "./globals.css";
import { AppPreferencesProvider } from "@/providers/AppPreferencesProvider";
import { SmoothScroll } from "@/providers/SmoothScroll";
import { AccessibilityDrawer } from "@/components/layout/AccessibilityDrawer";
import { PageTransition } from "@/components/layout/PageTransition";

const chakraPetch = Chakra_Petch({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-chakra-petch",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CampusOS — The Operating System for College Life",
  description:
    "Centralising attendance, assignments, notes, and announcements with an Academic Priority Engine.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${chakraPetch.variable} ${jetbrainsMono.variable} ${inter.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-[var(--bg-light)] text-[var(--text-primary-light)] antialiased selection:bg-[#EE3834] selection:text-white">
        <AppPreferencesProvider>
          <PageTransition />
          <SmoothScroll>
            {children}
            <AccessibilityDrawer />
          </SmoothScroll>
        </AppPreferencesProvider>
      </body>
    </html>
  );
}
