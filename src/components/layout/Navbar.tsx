"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { CampusCrest } from "@/components/brand/CampusCrest";
import { Button } from "@/components/ui/button";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import { cn } from "@/lib/utils";

interface NavbarProps {
  variant?: "light" | "dark";
  followLandingTheme?: boolean;
}

export function Navbar({ variant = "light", followLandingTheme = false }: NavbarProps) {
  const pathname = usePathname();
  const { t, landingTheme } = useAppPreferences();
  const [menuOpen, setMenuOpen] = useState(false);

  const links = [
    { href: "/#modules", label: t.nav.modules, match: "/#modules" },
    { href: "/roadmap", label: t.nav.roadmap, match: "/roadmap" },
    { href: "/#subjects", label: t.nav.about, match: "/#subjects" },
    { href: "/dashboard", label: t.nav.portal, match: "/dashboard" },
  ];

  const isDark = (followLandingTheme ? landingTheme : variant) === "dark";

  return (
    <>
      <header
        className={cn(
          "sticky top-0 z-40 w-full border-b px-6 py-4 md:px-12",
          isDark
            ? "border-white/10 bg-[#0D0D0D]/90 text-white backdrop-blur-sm"
            : "border-black/10 bg-[#FDFDFD]/90 text-[#0D0D0D] backdrop-blur-sm"
        )}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 focus-visible:outline-none">
            <CampusCrest variant={isDark ? "dark" : "light"} />
          </Link>

          {/* Centered tiny uppercase mono links */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-8 md:flex">
            {links.map((item) => {
              const active =
                item.match !== "/#modules" &&
                item.match !== "/#subjects" &&
                pathname?.startsWith(item.match);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={item.match === "/dashboard" ? false : undefined}
                  className={cn(
                    "font-mono text-[11px] font-medium uppercase tracking-[0.16em] transition-colors",
                    active
                      ? "text-[#EE3834]"
                      : isDark
                        ? "text-white/80 hover:text-[#EE3834]"
                        : "text-[#0D0D0D]/80 hover:text-[#EE3834]"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3">
            <Button
              asChild
              variant={isDark ? "darkSurface" : "default"}
              size="sm"
              className="hidden sm:inline-flex"
            >
              <Link href="/login">{t.nav.signIn}</Link>
            </Button>

            <button
              type="button"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              onClick={() => setMenuOpen((prev) => !prev)}
              className={cn(
                "inline-flex size-9 items-center justify-center border md:hidden",
                isDark
                  ? "border-white/20 text-white hover:border-[#EE3834]"
                  : "border-black/20 text-[#0D0D0D] hover:border-[#EE3834]"
              )}
            >
              {menuOpen ? <X className="size-4" /> : <Menu className="size-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Full-screen mobile menu overlay */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-between bg-dot-grid-dark p-6 text-white md:hidden">
          <div className="flex items-center justify-between border-b border-white/15 pb-4">
            <CampusCrest variant="dark" />
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMenuOpen(false)}
              className="inline-flex size-9 items-center justify-center border border-white/20 text-white hover:bg-[#EE3834] hover:border-[#EE3834]"
            >
              <X className="size-4" />
            </button>
          </div>

          <nav className="flex flex-col divide-y divide-white/10">
            {links.map((item, idx) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="flex items-center justify-between py-5 font-display text-3xl font-bold uppercase tracking-wide hover:text-[#EE3834]"
              >
                <span>{item.label}</span>
                <span className="font-mono text-xs text-white/50">0{idx + 1}</span>
              </Link>
            ))}
          </nav>

          <div className="flex items-center justify-between border-t border-white/15 pt-4">
            <span className="font-mono text-xs text-white/60">
              campus.isSynced = true;
            </span>
            <Button asChild variant="destructive" onClick={() => setMenuOpen(false)}>
              <Link href="/login">{t.nav.signIn}</Link>
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
