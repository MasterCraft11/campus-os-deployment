"use client";

import React, { useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { SectionSurface } from "@/components/brand/SectionSurface";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";

gsap.registerPlugin(useGSAP);

/**
 * Kinetic identity marquee band matching 00:36-00:40 in screen recording.mp4.
 * Runs continuous linear GSAP loop (`ease: "none"`) and stops cleanly when Animations OFF.
 */
export function MarqueeBand() {
  const { animationsEnabled, landingTheme } = useAppPreferences();
  const isDark = landingTheme === "dark";
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!animationsEnabled) {
        gsap.set(".marquee-track", { xPercent: 0 });
        return;
      }

      const tween = gsap.to(".marquee-track", {
        xPercent: -50,
        duration: 24,
        ease: "none",
        repeat: -1,
      });

      const el = containerRef.current;
      let isVisible = true;
      const syncPlayback = () => {
        if (isVisible && !document.hidden) tween.play();
        else tween.pause();
      };

      const obs =
        el && typeof IntersectionObserver !== "undefined"
          ? new IntersectionObserver((entries) => {
              isVisible = Boolean(entries[0]?.isIntersecting);
              syncPlayback();
            })
          : null;
      if (el && obs) obs.observe(el);
      document.addEventListener("visibilitychange", syncPlayback);

      return () => {
        obs?.disconnect();
        document.removeEventListener("visibilitychange", syncPlayback);
      };
    },
    { scope: containerRef, dependencies: [animationsEnabled], revertOnUpdate: true }
  );

  return (
    <SectionSurface
      theme={isDark ? "dark" : "white"}
      className={`border-t py-20 transition-colors duration-300 ${
        isDark ? "border-white/10" : "border-black/10"
      }`}
    >
      <div ref={containerRef} className="relative flex items-center justify-center overflow-hidden">
        {/* Background ghost marquee text */}
        <div
          aria-hidden="true"
          style={{ willChange: "transform" }}
          className={`marquee-track flex w-max gap-12 whitespace-nowrap font-display text-5xl font-bold uppercase tracking-widest md:text-7xl ${
            isDark ? "text-white/[0.07]" : "text-black/[0.06]"
          }`}
        >
          <span>CAMPUSOS • ATTENDANCE • DEADLINES • CLARITY •</span>
          <span>CAMPUSOS • ATTENDANCE • DEADLINES • CLARITY •</span>
        </div>

        {/* Center framed title */}
        <div className="absolute inset-0 flex items-center justify-center px-6">
          <div
            className={`relative border-x px-8 py-4 text-center ${
              isDark
                ? "border-white/20 bg-[#0D0D0D]/90 text-white"
                : "border-black/20 bg-white/90 text-[#0D0D0D]"
            }`}
          >
            <h2 className="font-display text-2xl font-bold uppercase tracking-wide md:text-4xl">
              ACADEMIC PRIORITY
              <br />
              ENGINE
            </h2>
          </div>
        </div>
      </div>
    </SectionSurface>
  );
}
