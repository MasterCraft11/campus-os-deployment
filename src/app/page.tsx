import { Suspense } from "react";
import { Preloader } from "@/components/layout/Preloader";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { HeroSection } from "@/components/landing/HeroSection";
import { HighlightsStrip } from "@/components/landing/HighlightsStrip";
import { ModulesMap } from "@/components/landing/ModulesMap";
import { RoadmapPreview } from "@/components/landing/RoadmapPreview";
import { SubjectCarousel } from "@/components/landing/SubjectCarousel";
import { LandingScorecardSlot } from "@/components/landing/LandingScorecardSlot";
import { MarqueeBand } from "@/components/landing/MarqueeBand";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Preloader />
      <Navbar variant="light" followLandingTheme />
      <main className="flex-1">
        <HeroSection />
        <HighlightsStrip />
        <ModulesMap />
        <RoadmapPreview />
        <Suspense fallback={<SubjectCarousel isFallback />}>
          <LandingScorecardSlot />
        </Suspense>
        <MarqueeBand />
      </main>
      <Footer followLandingTheme />
    </div>
  );
}
