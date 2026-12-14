"use client";

import React, { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";

gsap.registerPlugin(ScrollTrigger);

/**
 * Route-change curtain wipe (#0D0D0D) matching Preloader aesthetic.
 * Skipped on initial mount (handled by Preloader) and when Animations OFF.
 */
export function PageTransition() {
  const pathname = usePathname();
  const { animationsEnabled } = useAppPreferences();
  const curtainRef = useRef<HTMLDivElement>(null);
  const lastPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (lastPathRef.current === null) {
      lastPathRef.current = pathname;
      return;
    }
    if (lastPathRef.current === pathname) {
      return;
    }
    lastPathRef.current = pathname;

    const refreshFrame = requestAnimationFrame(() => {
      try {
        ScrollTrigger.refresh();
      } catch {
        // Ignore refresh errors during rapid route transitions
      }
    });

    if (!animationsEnabled || !curtainRef.current) {
      return () => cancelAnimationFrame(refreshFrame);
    }

    const target = curtainRef.current;
    const tween = gsap.fromTo(
      target,
      { yPercent: 0, autoAlpha: 0.92 },
      {
        yPercent: -100,
        autoAlpha: 0,
        duration: 0.35,
        ease: "power3.inOut",
        overwrite: true,
        onComplete: () => {
          gsap.set(target, { autoAlpha: 0, yPercent: -100 });
        },
      }
    );

    return () => {
      cancelAnimationFrame(refreshFrame);
      tween.kill();
      gsap.set(target, { autoAlpha: 0, yPercent: -100 });
    };
  }, [pathname, animationsEnabled]);

  return (
    <div
      ref={curtainRef}
      aria-hidden="true"
      style={{ willChange: "transform, opacity" }}
      className="pointer-events-none invisible fixed inset-0 z-50 bg-[#0D0D0D] opacity-0"
    />
  );
}
