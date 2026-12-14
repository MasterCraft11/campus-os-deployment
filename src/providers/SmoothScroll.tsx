"use client";

import React, { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import "lenis/dist/lenis.css";
import { ReactLenis } from "lenis/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";

gsap.registerPlugin(ScrollTrigger);

/**
 * Enables Lenis smooth scroll on public marketing pages only so interactive
 * Student/Faculty/Admin dashboards incur zero background rAF overhead.
 */
export function SmoothScroll({ children }: { children: React.ReactNode }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lenisRef = useRef<any>(null);
  const pathname = usePathname();
  const { animationsEnabled } = useAppPreferences();
  const useLenis = animationsEnabled && (pathname === "/" || pathname === "/roadmap");

  useEffect(() => {
    if (!useLenis) return;

    function update(time: number) {
      if (document.hidden) return;
      lenisRef.current?.lenis?.raf(time * 1000);
    }

    const lenis = lenisRef.current?.lenis;
    if (lenis) {
      lenis.on("scroll", ScrollTrigger.update);
    }

    gsap.ticker.add(update);
    gsap.ticker.lagSmoothing(0);

    return () => {
      if (lenis) {
        lenis.off("scroll", ScrollTrigger.update);
      }
      gsap.ticker.remove(update);
    };
  }, [useLenis]);

  if (!useLenis) {
    return <>{children}</>;
  }

  return (
    <ReactLenis
      ref={lenisRef}
      root
      options={{
        autoRaf: false,
        lerp: 0.08,
        smoothWheel: true,
      }}
    >
      {children}
    </ReactLenis>
  );
}

export default SmoothScroll;
