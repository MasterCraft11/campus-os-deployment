import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { SectionSurface } from "@/components/brand/SectionSurface";
import { BracketLabel } from "@/components/brand/BracketLabel";
import { RoadmapGrid } from "@/components/landing/RoadmapGrid";
import { Button } from "@/components/ui/button";

const ROADMAP_NODES = [
  {
    index: "01",
    tag: "V1.0 // AUTH",
    title: "ROLE-BASED ACCESS",
    subtitle: "STUDENT • FACULTY • ADMIN",
    variant: "high" as const,
    previewText: "Auth.js credentials + middleware + per-route role validation.",
  },
  {
    index: "02",
    tag: "V1.0 // CORE",
    title: "ATTENDANCE TRACKER",
    subtitle: "75% RISK WARNINGS",
    variant: "upcoming" as const,
    previewText: "Per-subject attendance logs with immediate low-attendance flags.",
  },
  {
    index: "03",
    tag: "V1.0 // ENGINE",
    title: "PRIORITY SCORING",
    subtitle: "48H • 75% • 7D RULES",
    variant: "upcoming" as const,
    previewText: "Transparent rule-based ranking for Today's Priorities panel.",
  },
  {
    index: "04",
    tag: "V1.0 // WORKSPACE",
    title: "ASSIGNMENTS & NOTICES",
    subtitle: "UNIFIED TIMELINE",
    variant: "upcoming" as const,
    previewText: "Faculty publish assignments and announcements straight to students.",
  },
  {
    index: "05",
    tag: "V2.0 // FUTURE",
    title: "EVENTS & CLUBS",
    subtitle: "DEFERRED POST-V1",
    variant: "upcoming" as const,
    previewText: "Modular directory ready for campus clubs and event calendars.",
  },
  {
    index: "06",
    tag: "V2.0 // FUTURE",
    title: "INTERNSHIP PORTAL",
    subtitle: "DEFERRED POST-V1",
    variant: "upcoming" as const,
    previewText: "Placement cell listings & application deadlines.",
  },
  {
    index: "07",
    tag: "V2.0 // FUTURE",
    title: "LOST & FOUND + MAP",
    subtitle: "DEFERRED POST-V1",
    variant: "upcoming" as const,
    previewText: "Campus block navigation and lost item board.",
  },
  {
    index: "08",
    tag: "V2.0 // FUTURE",
    title: "ML INSIGHTS & CHAT",
    subtitle: "DEFERRED POST-V1",
    variant: "upcoming" as const,
    previewText: "Predictive workload forecasting and academic assistant.",
  },
];

export default function RoadmapPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar variant="dark" />

      <SectionSurface theme="dark" className="relative flex-1 px-6 py-16 md:px-12 md:py-20">
        {/* Faint blueprint pitch/grid overlay matching [EXPERIMENTS LINEUP] */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-6 border border-white/10"
        >
          <div className="absolute inset-y-0 left-1/2 w-[1px] bg-white/10" />
          <div
            className="absolute top-1/2 left-1/2 size-56 -translate-x-1/2 -translate-y-1/2 border border-white/10"
            style={{ borderRadius: "9999px" }}
          />
        </div>

        <div className="relative z-10 mx-auto flex max-w-6xl flex-col gap-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-2">
              <BracketLabel variant="bracket" className="text-[#6795FF]">
                CAMPUSOS ARCHITECTURE LINEUP
              </BracketLabel>
              <h1 className="font-display text-4xl font-bold uppercase tracking-tight md:text-5xl">
                V1 CORE &amp; MODULAR ROADMAP
              </h1>
            </div>

            <Button asChild variant="darkSurface" size="sm">
              <Link href="/dashboard/student">&gt;&gt; OPEN PORTAL</Link>
            </Button>
          </div>

          <RoadmapGrid items={ROADMAP_NODES} />
        </div>
      </SectionSurface>

      <Footer />
    </div>
  );
}
