import React from "react";
import { cn } from "@/lib/utils";

interface PixelGlyphProps {
  pattern?: "arch" | "v";
  className?: string;
}

/**
 * Tiny 3x2 pixel ornament placed in hero corners.
 */
export function PixelGlyph({ pattern = "arch", className }: PixelGlyphProps) {
  return (
    <svg
      viewBox="0 0 12 8"
      fill="currentColor"
      aria-hidden="true"
      className={cn("h-2 w-3", className)}
    >
      {pattern === "arch" ? (
        <>
          <rect x="4" y="0" width="4" height="4" />
          <rect x="0" y="4" width="4" height="4" />
          <rect x="8" y="4" width="4" height="4" />
        </>
      ) : (
        <>
          <rect x="0" y="0" width="4" height="4" />
          <rect x="8" y="0" width="4" height="4" />
          <rect x="4" y="4" width="4" height="4" />
        </>
      )}
    </svg>
  );
}
