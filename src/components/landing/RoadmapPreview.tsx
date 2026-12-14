"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { SectionSurface } from "@/components/brand/SectionSurface";
import { Button } from "@/components/ui/button";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const ROADMAP_ITEMS = [
  {
    index: "01",
    phase: "V1.0",
    title: "ROLE-BASED AUTH & RBAC",
    tools: "AUTH.JS, PRISMA, SQLITE",
    summary: "Dedicated Student, Faculty, and Admin portals guarded by middleware and API checks.",
  },
  {
    index: "02",
    phase: "V1.0",
    title: "ACADEMIC PRIORITY ENGINE",
    tools: "TRANSPARENT RULE SCORING",
    summary: "Scores assignments (<48h), attendance (<75%), and exams (<7d) into actionable cards.",
  },
  {
    index: "03",
    phase: "V1.0",
    title: "FACULTY & ADMIN CONSOLES",
    tools: "ATTENDANCE, COURSES, ENROLMENTS",
    summary: "Fast attendance marking, deadline creation, announcement publishing, and enrolment management.",
  },
  {
    index: "04",
    phase: "V2.0",
    title: "MODULAR CAMPUS EXTENSIONS",
    tools: "EVENTS, CLUBS, INTERNSHIPS",
    summary: "Domain-isolated folder architecture ready to plug in clubs, events, and ML insights post-V1.",
  },
];

export function RoadmapPreview() {
  const { animationsEnabled, t } = useAppPreferences();
  const [idx, setIdx] = useState(0);
  const current = ROADMAP_ITEMS[idx];
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!animationsEnabled) {
        gsap.set(".roadmap-reveal", { autoAlpha: 1, y: 0 });
        return;
      }

      gsap.fromTo(
        ".roadmap-reveal",
        { y: 24, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.55,
          ease: "power3.out",
          scrollTrigger: {
            trigger: containerRef.current,
            start: "top 80%",
            once: true,
          },
        }
      );
    },
    { scope: containerRef, dependencies: [animationsEnabled], revertOnUpdate: true }
  );

  useGSAP(
    () => {
      if (!animationsEnabled) return;
      gsap.fromTo(
        ".roadmap-deck-card",
        { x: 18, autoAlpha: 0 },
        { x: 0, autoAlpha: 1, duration: 0.35, ease: "power3.out" }
      );
    },
    { scope: containerRef, dependencies: [idx, animationsEnabled], revertOnUpdate: true }
  );

  return (
    <SectionSurface theme="dark" className="px-6 py-16 md:px-12 md:py-20">
      <div ref={containerRef}>
        <div className="roadmap-reveal mx-auto flex max-w-7xl flex-col gap-10">
        <h2 className="text-center font-display text-3xl font-bold uppercase tracking-wider md:text-4xl">
          {t.roadmap.title}
        </h2>

        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12">
          <div className="flex flex-col gap-2 font-mono text-xs md:col-span-4">
            <div>
              <span className="text-white/50">PHASE: </span>
              <span className="font-bold text-white">{current.phase}</span>
            </div>
            <div>
              <span className="text-white/50">TITLE: </span>
              <span className="font-bold text-white">{current.title}</span>
            </div>
            <div>
              <span className="text-white/50">STACK: </span>
              <span className="text-[#6795FF]">{current.tools}</span>
            </div>
          </div>

          <div className="flex flex-col items-center gap-6 md:col-span-4">
            <div className="relative flex w-full max-w-sm items-center justify-between gap-3">
              <button
                type="button"
                aria-label="Previous roadmap card"
                onClick={() => setIdx((p) => (p - 1 + ROADMAP_ITEMS.length) % ROADMAP_ITEMS.length)}
                className="inline-flex size-8 shrink-0 items-center justify-center border border-white/25 text-white transition-colors hover:bg-[#EE3834] hover:border-[#EE3834]"
              >
                <ChevronLeft className="size-4" />
              </button>

              <div className="roadmap-deck-card relative w-full border border-[#304FBB] bg-gradient-to-br from-[#304FBB] to-[#0D0D0D] p-6 text-center shadow-[8px_8px_0px_#EE3834]">
                <span className="font-mono text-[10px] uppercase tracking-widest text-white/75">
                  [{current.phase}]
                </span>
                <h3 className="mt-2 font-display text-xl font-bold uppercase">
                  {current.title}
                </h3>
                <p className="mt-2 text-xs text-white/80">{current.summary}</p>
              </div>

              <button
                type="button"
                aria-label="Next roadmap card"
                onClick={() => setIdx((p) => (p + 1) % ROADMAP_ITEMS.length)}
                className="inline-flex size-8 shrink-0 items-center justify-center border border-white/25 text-white transition-colors hover:bg-[#EE3834] hover:border-[#EE3834]"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>

            <Button
              asChild
              variant="outline"
              className="border-white/30 text-white hover:bg-[#EE3834] hover:border-[#EE3834]"
            >
              <Link href="/roadmap">{t.roadmap.viewAll}</Link>
            </Button>
          </div>

          <div className="flex flex-col gap-2 md:col-span-4 md:items-end md:text-right">
            <span className="font-mono text-sm font-bold text-[#EE3834]">
              #{current.index}
            </span>
            <p className="max-w-xs text-sm text-white/75">{current.summary}</p>
          </div>
        </div>
        </div>
      </div>
    </SectionSurface>
  );
}
