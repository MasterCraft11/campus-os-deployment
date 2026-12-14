"use client";

import React, { useEffect, useState } from "react";
import { CampusCrest } from "@/components/brand/CampusCrest";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";

/**
 * Initial loading screen (#0D0D0D) with circular percentage ring
 * swapping to the CampusCrest before revealing the page.
 */
export function Preloader() {
  const { animationsEnabled } = useAppPreferences();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const [showCrest, setShowCrest] = useState(false);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!animationsEnabled) {
      setVisible(false);
      return;
    }
    const alreadyPlayed = sessionStorage.getItem("campusos_loaded");
    if (alreadyPlayed) {
      setVisible(false);
      return;
    }

    setVisible(true);
    let frame = 0;
    let exitTimer: ReturnType<typeof setTimeout> | undefined;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    let finished = false;
    const start = performance.now();
    const duration = 900;

    const finish = () => {
      if (finished) return;
      finished = true;
      setProgress(100);
      setShowCrest(true);
      try {
        sessionStorage.setItem("campusos_loaded", "1");
      } catch {
        // Ignore restricted storage
      }
      exitTimer = setTimeout(() => setExiting(true), 250);
      hideTimer = setTimeout(() => setVisible(false), 650);
    };

    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, Math.round((elapsed / duration) * 100));
      setProgress(pct);

      if (pct < 100) {
        frame = requestAnimationFrame(tick);
      } else {
        finish();
      }
    };

    // Safety timer prevents rAF throttling in background tabs from keeping the overlay stuck
    const fallbackTimer = setTimeout(finish, 1800);
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(fallbackTimer);
      if (exitTimer) clearTimeout(exitTimer);
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, [animationsEnabled]);

  if (!visible) return null;

  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (progress / 100) * circumference;

  return (
    <div
      aria-label="Loading CampusOS"
      onClick={() => {
        try {
          sessionStorage.setItem("campusos_loaded", "1");
        } catch {
          // Ignore restricted storage
        }
        setExiting(true);
        setVisible(false);
      }}
      className={`fixed inset-0 z-50 flex flex-col justify-between bg-[#0D0D0D] p-6 text-white transition-transform duration-300 ease-in-out md:p-12 ${
        exiting ? "pointer-events-none -translate-y-full" : "translate-y-0"
      }`}
    >
      <div className="font-display text-3xl font-bold uppercase tracking-wider md:text-5xl">
        CAMPUS
      </div>

      <div className="relative mx-auto flex size-52 items-center justify-center">
        <svg className="size-full -rotate-90" viewBox="0 0 200 200">
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1.5"
          />
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>

        <div className="absolute inset-0 flex items-center justify-center">
          {showCrest ? (
            <CampusCrest variant="dark" className="size-16" />
          ) : (
            <span className="font-display text-4xl font-bold tabular-nums tracking-wider">
              {progress}%
            </span>
          )}
        </div>
      </div>

      <div className="self-end font-display text-3xl font-bold uppercase tracking-wider md:text-5xl">
        OPERATING SYSTEM
      </div>
    </div>
  );
}
