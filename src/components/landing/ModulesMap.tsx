"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { Layers } from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { SectionSurface } from "@/components/brand/SectionSurface";
import { CornerFrame } from "@/components/brand/CornerFrame";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import { cn } from "@/lib/utils";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface ModuleNode {
  id: string;
  label: string;
  title: string;
  description: string;
  scope: string;
  release: string;
  isBlue?: boolean;
  gridPos: string;
}

const MODULES: ModuleNode[] = [
  {
    id: "01",
    label: "ATTENDANCE",
    title: "ATTENDANCE LEDGER",
    description:
      "Faculty mark per-class attendance in seconds. Students get live percentage breakdowns per subject with automatic warnings whenever any subject drops below 75%.",
    scope: "STUDENT • FACULTY",
    release: "V1.0 CORE",
    isBlue: true,
    gridPos: "col-start-2 row-start-1",
  },
  {
    id: "02",
    label: "ASSIGNMENTS",
    title: "ASSIGNMENT DEADLINES",
    description:
      "Structured submission timelines with clear due dates. Eliminates missed PDFs buried across messaging channels.",
    scope: "STUDENT • FACULTY",
    release: "V1.0 CORE",
    gridPos: "col-start-1 row-start-2",
  },
  {
    id: "03",
    label: "NOTES",
    title: "COURSE RESOURCES",
    description:
      "Subject-organized course references, syllabus units, and exam schedules mapped directly to enrolled courses.",
    scope: "STUDENT • FACULTY",
    release: "V1.0 CORE",
    gridPos: "col-start-3 row-start-2",
  },
  {
    id: "04",
    label: "NOTICES",
    title: "ANNOUNCEMENTS",
    description:
      "Verified course-specific and campus-wide announcements posted directly by faculty and administration.",
    scope: "ALL ROLES",
    release: "V1.0 CORE",
    gridPos: "col-start-1 row-start-3",
  },
  {
    id: "05",
    label: "PRIORITY",
    title: "ACADEMIC PRIORITY ENGINE",
    description:
      "Transparent rule-based scoring engine: due within 48h = High, attendance below 75% = Attention, exam within 7 days = Upcoming.",
    scope: "STUDENT DASHBOARD",
    release: "V1.0 ENGINE",
    gridPos: "col-start-3 row-start-3",
  },
];

const MODULE_SECTION_MAP: Record<string, string> = {
  "01": "attendance",
  "02": "assignments",
  "03": "notes",
  "04": "announcements",
  "05": "priorities",
};

export function ModulesMap() {
  const { animationsEnabled, t } = useAppPreferences();
  const [selectedId, setSelectedId] = useState("05");
  const active = MODULES.find((m) => m.id === selectedId) ?? MODULES[4];
  const activeSection = MODULE_SECTION_MAP[active.id] ?? "home";
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!animationsEnabled) {
        gsap.set(".modules-reveal", { autoAlpha: 1, y: 0 });
        return;
      }

      gsap.fromTo(
        ".modules-reveal",
        { y: 24, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.55,
          stagger: 0.1,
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

  // Vertical slot-digit roll & description cross-fade on module selection
  useGSAP(
    () => {
      if (!animationsEnabled) return;
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.fromTo(
        ".module-digit",
        { yPercent: 65, autoAlpha: 0 },
        { yPercent: 0, autoAlpha: 1, duration: 0.35 }
      ).fromTo(
        ".module-detail",
        { y: 10, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: 0.25 },
        "<0.05"
      );
    },
    { scope: containerRef, dependencies: [selectedId, animationsEnabled], revertOnUpdate: true }
  );

  return (
    <SectionSurface theme="deep-blue" id="modules" className="px-6 py-16 md:px-12 md:py-20">
      <div
        ref={containerRef}
        className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 md:grid-cols-12"
      >
        {/* Left: Giant counter & section title */}
        <div className="modules-reveal flex flex-col gap-6 md:col-span-4">
          <CornerFrame color="light">
            <Layers className="size-6 text-white" />
          </CornerFrame>

          <div className="overflow-hidden">
            <span className="module-digit block font-display text-7xl font-bold leading-none tabular-nums md:text-8xl">
              {active.id}
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[11px] uppercase tracking-widest text-[#6795FF]">
              {t.modules.eyebrow}
            </span>
            <h2 className="font-display text-2xl font-bold uppercase tracking-wide">
              {t.modules.title}
            </h2>
            <p className="text-sm text-white/75">{t.modules.subtitle}</p>
          </div>
        </div>

        {/* Center: Architectural Blueprint Grid Map */}
        <div className="modules-reveal flex flex-col items-center gap-4 md:col-span-4">
          <div className="relative w-full max-w-[300px] border border-white/30 bg-[#040E21]/85 p-5">
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 h-[1px] bg-white/15" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 w-[1px] bg-white/15" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-1/2 size-24 -translate-x-1/2 -translate-y-1/2 border border-white/15"
              style={{ borderRadius: "9999px" }}
            />

            <div className="relative z-10 flex items-center justify-between pb-4 font-mono text-[10px] text-white/45">
              <span>(0,1)</span>
              <span>(1,1)</span>
            </div>

            <div className="relative z-10 grid grid-cols-3 grid-rows-3 place-items-center gap-y-8 py-4">
              {MODULES.map((mod) => {
                const isSelected = mod.id === active.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onMouseEnter={() => setSelectedId(mod.id)}
                    onClick={() => setSelectedId(mod.id)}
                    className={cn(
                      "flex flex-col items-center gap-1.5 focus-visible:outline-none",
                      mod.gridPos
                    )}
                  >
                    <div
                      className={cn(
                        "relative flex size-9 items-center justify-center font-mono text-xs font-bold text-white transition-transform duration-200",
                        mod.isBlue ? "bg-[#2976FC]" : "bg-[#F4382F]",
                        isSelected && "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#040E21]"
                      )}
                    >
                      {mod.id}
                    </div>
                    <span className="font-mono text-[10px] tracking-wider text-white/85">
                      {mod.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative z-10 flex items-center justify-between pt-4 font-mono text-[10px] text-white/45">
              <span>(0,0)</span>
              <span>(1,0)</span>
            </div>
          </div>

          <Link
            href={`/dashboard?section=${activeSection}`}
            prefetch={false}
            className="font-mono text-[11px] uppercase tracking-widest text-white/85 underline-offset-4 hover:text-[#6795FF] hover:underline"
          >
            {t.modules.clickToExplore}
          </Link>
        </div>

        {/* Right: Active module description */}
        <div className="modules-reveal module-detail flex flex-col gap-4 md:col-span-4 md:items-end md:text-right">
          <h3 className="font-display text-2xl font-bold uppercase tracking-wide">
            {active.title}
          </h3>
          <p className="max-w-sm text-sm leading-relaxed text-white/80">
            {active.description}
          </p>
          <div className="mt-2 flex flex-col gap-1 font-mono text-[11px] uppercase text-white/60">
            <span>SCOPE: {active.scope}</span>
            <span>STATUS: {active.release}</span>
          </div>
        </div>
      </div>
    </SectionSurface>
  );
}
