"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { SectionSurface } from "@/components/brand/SectionSurface";
import { CornerFrame } from "@/components/brand/CornerFrame";
import { SubjectCard } from "@/components/design-system/SubjectCard";
import { Button } from "@/components/ui/button";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import {
  DEMO_LANDING_SUBJECTS,
  type LandingAttendanceScorecard,
} from "@/modules/attendance/student-attendance";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const FALLBACK_SCORECARD: LandingAttendanceScorecard = {
  mode: "sample",
  isSample: true,
  overallPercentage: null,
  totalPresent: 0,
  totalClasses: 0,
  subjects: DEMO_LANDING_SUBJECTS,
};

export function SubjectCarousel({
  scorecard = FALLBACK_SCORECARD,
  isFallback = false,
}: {
  scorecard?: LandingAttendanceScorecard;
  isFallback?: boolean;
}) {
  const { animationsEnabled, t } = useAppPreferences();
  const [idx, setIdx] = useState(0);
  const subjects = scorecard.subjects;
  const safeIdx = subjects.length > 0 ? idx % subjects.length : 0;
  const current = subjects[safeIdx];
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!animationsEnabled) {
        gsap.set(".subject-reveal", { autoAlpha: 1, y: 0 });
        return;
      }

      gsap.fromTo(
        ".subject-reveal",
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

  useGSAP(
    () => {
      if (!animationsEnabled) return;
      gsap.fromTo(
        ".subject-card-swap",
        { x: 16, autoAlpha: 0 },
        { x: 0, autoAlpha: 1, duration: 0.32, ease: "power3.out" }
      );
    },
    { scope: containerRef, dependencies: [safeIdx, animationsEnabled], revertOnUpdate: true }
  );

  const isLowOverall =
    scorecard.overallPercentage !== null && scorecard.overallPercentage < 75;

  return (
    <SectionSurface
      theme="red"
      withCornerStripes
      id={isFallback ? undefined : "subjects"}
      className="px-6 py-16 md:px-12 md:py-20"
    >
      <div
        ref={containerRef}
        className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 md:grid-cols-12"
      >
        <div className="subject-reveal flex flex-col items-start gap-4 md:col-span-6">
          <CornerFrame color="light">
            <BookOpen className="size-6 text-white" />
          </CornerFrame>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-white/85">
              {t.subjects.eyebrow}
            </span>
            {scorecard.isSample && (
              <span className="border border-white/60 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-white">
                SAMPLE DATA
              </span>
            )}
          </div>
          <h2 className="font-display text-4xl font-bold uppercase leading-tight md:text-5xl">
            {t.subjects.title}
          </h2>
          <p className="max-w-md text-sm text-white/90">{t.subjects.subtitle}</p>
          {scorecard.mode === "student" && scorecard.overallPercentage !== null && (
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-white">
              OVERALL ATTENDANCE:{" "}
              <span
                className={
                  isLowOverall
                    ? "bg-white px-1.5 py-0.5 text-[#EE3834]"
                    : "bg-[#3051A1] px-1.5 py-0.5 text-white"
                }
              >
                {scorecard.overallPercentage}%
              </span>{" "}
              ({scorecard.totalPresent}/{scorecard.totalClasses} CLASSES)
            </p>
          )}
          <Button
            asChild
            variant="outline"
            className="mt-2 border-white text-white hover:bg-[#0D0D0D] hover:border-[#0D0D0D]"
          >
            <Link href="/dashboard?section=attendance" prefetch={false}>
              {t.subjects.cta}
            </Link>
          </Button>
        </div>

        <div className="subject-reveal flex justify-center md:col-span-6">
          <div className="subject-card-swap w-full max-w-[340px]">
            {scorecard.mode === "empty" || !current ? (
              <div className="flex w-full max-w-[340px] flex-col border border-[#0D0D0D] bg-white text-[#0D0D0D] shadow-[8px_8px_0px_rgba(13,13,13,0.18)]">
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="font-mono text-[10px] font-medium uppercase tracking-widest text-[#6B7280]">
                    PORTAL
                  </span>
                  <span className="font-display text-xs font-bold uppercase tracking-widest">
                    SUBJECT
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#6B7280]">--</span>
                </div>
                <div className="h-2.5 w-full bg-[#3051A1]" />
                <div className="flex flex-col items-center justify-center gap-4 bg-[#FA4654] px-5 py-12 text-center text-white">
                  <h3 className="font-display text-xl font-bold uppercase tracking-wide">
                    NO ATTENDANCE RECORDED YET
                  </h3>
                  <p className="font-mono text-xs text-white/90">
                    Your real subject scores will appear once faculty log classes.
                  </p>
                </div>
                <div className="h-2.5 w-full bg-[#3051A1]" />
                <div className="px-4 py-3 text-center">
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-[#0D0D0D]">
                    NO ATTENDANCE RECORDED YET
                  </p>
                </div>
              </div>
            ) : (
              <SubjectCard
                headerLabel={scorecard.isSample ? "SAMPLE DATA" : "SUBJECT"}
                subjectCode={current.code}
                subjectName={current.name}
                percentage={current.percentage}
                statusLine={current.status}
                onPrev={
                  subjects.length > 1
                    ? () => setIdx((p) => (p - 1 + subjects.length) % subjects.length)
                    : undefined
                }
                onNext={
                  subjects.length > 1
                    ? () => setIdx((p) => (p + 1) % subjects.length)
                    : undefined
                }
              />
            )}
          </div>
        </div>
      </div>
    </SectionSurface>
  );
}
