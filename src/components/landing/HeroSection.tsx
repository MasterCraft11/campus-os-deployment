"use client";

import React, { useCallback, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Cpu } from "lucide-react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { SectionSurface } from "@/components/brand/SectionSurface";
import { BracketLabel } from "@/components/brand/BracketLabel";
import { CornerFrame } from "@/components/brand/CornerFrame";
import { PixelGlyph } from "@/components/brand/PixelGlyphs";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import { StaticPolyhedronFallback } from "@/components/three/HeroPolyhedron";

gsap.registerPlugin(useGSAP);

const HeroPolyhedron = dynamic(() => import("@/components/three/HeroPolyhedron"), {
  ssr: false,
  loading: () => <StaticPolyhedronFallback />,
});

const ROLE_ROTATION_TAGS = [
  "STUDENT • PRIORITY",
  "FACULTY • ATTENDANCE",
  "ADMIN • ENROLMENT",
];

const SCRAMBLE_UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789•";
const SCRAMBLE_LOWER = "abcdefghijklmnopqrstuvwxyz0123456789_";

/**
 * Animates a text string into `target` via character-by-character GSAP decode.
 */
function runScrambleTween(
  from: string,
  target: string,
  charset: string,
  duration: number,
  onUpdate: (value: string) => void
) {
  const state = { progress: 0 };
  return gsap.to(state, {
    progress: 1,
    duration,
    ease: "power2.out",
    onUpdate: () => {
      const len = Math.round(from.length + (target.length - from.length) * state.progress);
      const revealed = Math.floor(state.progress * target.length);
      let out = "";
      for (let i = 0; i < len; i++) {
        const ch = target[i];
        if (i < revealed && ch !== undefined) {
          out += ch;
        } else if (ch === " " || ch === "•") {
          out += ch;
        } else {
          out +=
            charset[Math.floor((i * 7 + state.progress * 37) % charset.length)];
        }
      }
      onUpdate(out);
    },
    onComplete: () => onUpdate(target),
  });
}

export function HeroSection() {
  const router = useRouter();
  const handleFaceClick = useCallback(
    (section?: string) => {
      if (section === "modules") {
        router.push("/#modules");
      } else {
        router.push(section ? `/dashboard?section=${section}` : "/dashboard");
      }
    },
    [router]
  );
  const { animationsEnabled, landingTheme, t } = useAppPreferences();
  const isDark = landingTheme === "dark";
  const [roleIdx, setRoleIdx] = useState(0);
  const [displayedRole, setDisplayedRole] = useState(ROLE_ROTATION_TAGS[0]);
  const [isCodeHovered, setIsCodeHovered] = useState(false);
  const [displayedCodeValue, setDisplayedCodeValue] = useState("undefined");
  const [hoveringFace, setHoveringFace] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const xToRef = useRef<gsap.QuickToFunc | null>(null);
  const yToRef = useRef<gsap.QuickToFunc | null>(null);
  const pointerPosRef = useRef({ x: 0, y: 0, hasMoved: false });
  const prevRoleIdxRef = useRef(0);
  const prevCodeHoverRef = useRef(false);

  // Kinetic hero entrance & quickTo cursor setup
  useGSAP(
    () => {
      if (tooltipRef.current) {
        gsap.set(tooltipRef.current, { xPercent: -50 });
        xToRef.current = gsap.quickTo(tooltipRef.current, "x", {
          duration: 0.14,
          ease: "power3.out",
        });
        yToRef.current = gsap.quickTo(tooltipRef.current, "y", {
          duration: 0.14,
          ease: "power3.out",
        });
      }

      if (!animationsEnabled) {
        gsap.set(".hero-reveal", { autoAlpha: 1, y: 0 });
        return;
      }

      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.fromTo(
        ".hero-reveal",
        { y: 24, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: 0.55, stagger: 0.08 }
      );
    },
    { scope: containerRef, dependencies: [animationsEnabled], revertOnUpdate: true }
  );

  // Role bracket tag scramble transition on polyhedron rotation
  useGSAP(
    () => {
      const target = ROLE_ROTATION_TAGS[roleIdx] ?? ROLE_ROTATION_TAGS[0];
      if (!animationsEnabled || prevRoleIdxRef.current === roleIdx) {
        prevRoleIdxRef.current = roleIdx;
        setDisplayedRole(target);
        return;
      }
      prevRoleIdxRef.current = roleIdx;
      runScrambleTween(displayedRole, target, SCRAMBLE_UPPER, 0.36, setDisplayedRole);
    },
    { scope: containerRef, dependencies: [roleIdx, animationsEnabled], revertOnUpdate: true }
  );

  // Hover scramble animation for `missed_deadlines = undefined;` -> `trouble;`
  useGSAP(
    () => {
      const target = isCodeHovered ? "trouble" : "undefined";
      const from = isCodeHovered ? "undefined" : "trouble";
      if (!animationsEnabled || prevCodeHoverRef.current === isCodeHovered) {
        prevCodeHoverRef.current = isCodeHovered;
        setDisplayedCodeValue(target);
        return;
      }
      prevCodeHoverRef.current = isCodeHovered;
      runScrambleTween(from, target, SCRAMBLE_LOWER, 0.42, setDisplayedCodeValue);
    },
    { scope: containerRef, dependencies: [isCodeHovered, animationsEnabled], revertOnUpdate: true }
  );

  // Cursor-following label visibility tween
  useGSAP(
    () => {
      if (!tooltipRef.current) return;
      if (hoveringFace && pointerPosRef.current.hasMoved) {
        gsap.set(tooltipRef.current, {
          x: pointerPosRef.current.x,
          y: pointerPosRef.current.y + 18,
        });
      }
      gsap.to(tooltipRef.current, {
        autoAlpha: hoveringFace ? 1 : 0,
        scale: hoveringFace ? 1 : 0.92,
        duration: animationsEnabled ? 0.16 : 0,
        ease: "power2.out",
      });
    },
    { scope: containerRef, dependencies: [hoveringFace, animationsEnabled] }
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    pointerPosRef.current = { x: e.clientX, y: e.clientY, hasMoved: true };
    xToRef.current?.(e.clientX);
    yToRef.current?.(e.clientY + 18);
  };

  return (
    <SectionSurface
      theme={isDark ? "dark" : "light"}
      onMouseMove={handleMouseMove}
      className="relative px-6 py-10 transition-colors duration-300 md:px-12 md:py-14"
    >
      <div ref={containerRef} className="mx-auto flex max-w-7xl flex-col gap-6">
        {/* Compositor-accelerated cursor-following label */}
        <div
          ref={tooltipRef}
          style={{ willChange: "transform, opacity" }}
          className={`pointer-events-none invisible fixed top-0 left-0 z-50 border px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider opacity-0 ${
            isDark
              ? "border-[#A855F7] bg-[#0D0D0D] text-white shadow-[4px_4px_0px_#A855F7]"
              : "border-[#0D0D0D] bg-white text-[#0D0D0D] shadow-[4px_4px_0px_#0D0D0D]"
          }`}
        >
          {t.hero.clickToView}
        </div>

        {/* Top Meta Row */}
        <div className="hero-reveal flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-2">
            <BracketLabel
              variant="bracket"
              className={`hero-role-tag ${isDark ? "text-white" : "text-[#0D0D0D]"}`}
            >
              {displayedRole}
            </BracketLabel>
            <BracketLabel
              variant="comment"
              className={isDark ? "text-white/60" : "text-[#6B7280]"}
            >
              WELCOME TO CAMPUSOS
            </BracketLabel>
          </div>
          <div
            onMouseEnter={() => setIsCodeHovered(true)}
            onMouseLeave={() => setIsCodeHovered(false)}
            className="cursor-default select-none"
          >
            <BracketLabel
              variant="code"
              className={isDark ? "text-white/60" : "text-[#6B7280]"}
            >
              <span className={`font-bold ${isDark ? "text-white" : "text-[#0D0D0D]"}`}>
                missed_deadlines
              </span>{" "}
              <span className="text-[#EE3834]">=</span>{" "}
              <span
                className={`inline-block min-w-[10ch] transition-colors duration-200 ${
                  isCodeHovered
                    ? isDark
                      ? "font-semibold text-[#C084FC]"
                      : "font-semibold text-[#2976FC]"
                    : isDark
                      ? "text-white/60"
                      : "text-[#6B7280]"
                }`}
              >
                {displayedCodeValue}
                <span className="text-[#EE3834]">;</span>
              </span>
            </BracketLabel>
          </div>
        </div>

        {/* Center 3D Wireframe Polyhedron */}
        <div className="hero-reveal flex min-h-[340px] items-center justify-center md:min-h-[430px]">
          <HeroPolyhedron
            animationsEnabled={animationsEnabled}
            theme={landingTheme}
            onFaceHoverChange={setHoveringFace}
            onRoleCycle={setRoleIdx}
            onFaceClick={handleFaceClick}
          />
        </div>

        {/* Bottom Headline & Blurb */}
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="hero-reveal flex flex-col gap-4">
            <CornerFrame color={isDark ? "light" : "dark"}>
              <Cpu className={`size-5 ${isDark ? "text-white" : "text-[#0D0D0D]"}`} />
            </CornerFrame>
            <h1 className="max-w-xl font-display text-3xl font-bold uppercase leading-[1.05] tracking-tight md:text-5xl">
              {t.hero.headline}
            </h1>
            <PixelGlyph pattern="arch" className={isDark ? "text-white" : "text-[#0D0D0D]"} />
          </div>

          <div className="hero-reveal flex max-w-sm flex-col items-start gap-4 md:items-end md:text-right">
            <p className={`text-sm ${isDark ? "text-white/70" : "text-[#6B7280]"}`}>
              {t.hero.blurb}
            </p>
            <PixelGlyph pattern="v" className={isDark ? "text-white" : "text-[#0D0D0D]"} />
          </div>
        </div>
      </div>
    </SectionSurface>
  );
}
