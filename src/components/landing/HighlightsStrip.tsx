"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, FolderKanban } from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { SectionSurface } from "@/components/brand/SectionSurface";
import { CornerFrame } from "@/components/brand/CornerFrame";
import { Button } from "@/components/ui/button";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const HIGHLIGHTS = [
  {
    code: "01 // ATTENDANCE",
    title: "SUBJECT THRESHOLDS",
    role: "Student • Faculty",
    summary: "Real-time per-subject attendance tracking with automatic <75% risk alerts.",
    href: "/dashboard?section=attendance",
  },
  {
    code: "02 // PRIORITY",
    title: "PRIORITY ENGINE",
    role: "Rule-Based Scoring",
    summary: "Ranks urgent deadlines (<48h), low attendance (<75%), and exams (<7d) transparently.",
    href: "/dashboard?section=priorities",
  },
  {
    code: "03 // FEED",
    title: "ANNOUNCEMENTS",
    role: "Faculty • Admin",
    summary: "Unified academic notices across courses without scrolling through chat groups.",
    href: "/dashboard?section=announcements",
  },
];

export function HighlightsStrip() {
  const { animationsEnabled, landingTheme } = useAppPreferences();
  const isDark = landingTheme === "dark";
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!animationsEnabled) {
        gsap.set(".highlight-card", { autoAlpha: 1, y: 0 });
        return;
      }

      gsap.fromTo(
        ".highlight-card",
        { y: 28, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.5,
          stagger: 0.1,
          ease: "power3.out",
          scrollTrigger: {
            trigger: containerRef.current,
            start: "top 82%",
            once: true,
          },
        }
      );
    },
    { scope: containerRef, dependencies: [animationsEnabled], revertOnUpdate: true }
  );

  return (
    <SectionSurface
      theme={isDark ? "dark" : "white"}
      className={`border-t px-6 py-14 transition-colors duration-300 md:px-12 ${
        isDark ? "border-white/10" : "border-black/10"
      }`}
    >
      <div ref={containerRef} className="mx-auto flex max-w-7xl flex-col gap-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <CornerFrame color={isDark ? "light" : "dark"} size="sm">
              <FolderKanban className={`size-4 ${isDark ? "text-white" : "text-[#0D0D0D]"}`} />
            </CornerFrame>
            <h2 className="font-display text-2xl font-bold uppercase tracking-wide md:text-3xl">
              CORE WORKSPACES
            </h2>
          </div>

          <Button
            asChild
            variant="outline"
            size="sm"
            className={
              isDark
                ? "border-white/25 bg-transparent text-white hover:border-[#A855F7] hover:bg-[#A855F7]"
                : undefined
            }
          >
            <Link href="/dashboard" prefetch={false}>&gt;&gt; OPEN PORTAL</Link>
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {HIGHLIGHTS.map((item, idx) => (
            <div
              key={item.code}
              className={`highlight-card flex flex-col justify-between border p-6 transition-colors duration-200 ${
                isDark
                  ? idx === activeIdx
                    ? "border-[#A855F7] bg-[#181224]"
                    : "border-white/15 bg-[#131313]"
                  : idx === activeIdx
                    ? "border-[#0D0D0D] bg-[#FDFDFD]"
                    : "border-black/15 bg-white"
              }`}
            >
              <div>
                <span
                  className={`font-mono text-[11px] uppercase tracking-widest ${
                    isDark ? "text-[#C084FC]" : "text-[#3051A1]"
                  }`}
                >
                  {item.code}
                </span>
                <h3 className="mt-2 font-display text-2xl font-bold uppercase">
                  {item.title}
                </h3>
                <p className={`mt-2 text-sm ${isDark ? "text-white/70" : "text-[#6B7280]"}`}>
                  {item.summary}
                </p>
              </div>

              <div
                className={`mt-6 flex items-center justify-between border-t pt-4 ${
                  isDark ? "border-white/10" : "border-black/10"
                }`}
              >
                <span
                  className={`font-mono text-[11px] ${
                    isDark ? "text-white/60" : "text-[#6B7280]"
                  }`}
                >
                  {item.role}
                </span>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className={
                    isDark
                      ? "border-white/25 bg-transparent text-white hover:border-[#A855F7] hover:bg-[#A855F7]"
                      : undefined
                  }
                >
                  <Link href={item.href} prefetch={false}>VIEW MODULE</Link>
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Highlight previous"
            onClick={() => setActiveIdx((prev) => (prev - 1 + HIGHLIGHTS.length) % HIGHLIGHTS.length)}
            className={`inline-flex size-9 items-center justify-center border transition-colors ${
              isDark
                ? "border-white/20 bg-[#131313] text-white hover:border-[#A855F7] hover:bg-[#A855F7]"
                : "border-black/20 bg-white hover:bg-[#0D0D0D] hover:text-white"
            }`}
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Highlight next"
            onClick={() => setActiveIdx((prev) => (prev + 1) % HIGHLIGHTS.length)}
            className={`inline-flex size-9 items-center justify-center border transition-colors ${
              isDark
                ? "border-white/20 bg-[#131313] text-white hover:border-[#A855F7] hover:bg-[#A855F7]"
                : "border-black/20 bg-white hover:bg-[#0D0D0D] hover:text-white"
            }`}
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
    </SectionSurface>
  );
}
