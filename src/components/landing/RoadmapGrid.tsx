"use client";

import React, { useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { LineupCard, type LineupCardProps } from "@/components/design-system/LineupCard";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";

gsap.registerPlugin(useGSAP);

interface RoadmapGridProps {
  items: LineupCardProps[];
}

export function RoadmapGrid({ items }: RoadmapGridProps) {
  const { animationsEnabled } = useAppPreferences();
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!animationsEnabled) {
        gsap.set(".roadmap-node", { autoAlpha: 1, y: 0 });
        return;
      }

      gsap.fromTo(
        ".roadmap-node",
        { y: 20, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.45,
          stagger: 0.06,
          ease: "power3.out",
        }
      );
    },
    { scope: containerRef, dependencies: [animationsEnabled], revertOnUpdate: true }
  );

  return (
    <div ref={containerRef} className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((node) => (
        <div key={node.index} className="roadmap-node">
          <LineupCard {...node} />
        </div>
      ))}
    </div>
  );
}
