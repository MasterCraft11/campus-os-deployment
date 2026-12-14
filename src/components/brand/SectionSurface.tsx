import React from "react";
import { cn } from "@/lib/utils";

export type SurfaceTheme = "light" | "dark" | "deep-blue" | "red" | "white";

interface SectionSurfaceProps extends React.HTMLAttributes<HTMLElement> {
  theme?: SurfaceTheme;
  withCornerStripes?: boolean;
  children: React.ReactNode;
}

const SURFACE_CLASSES: Record<SurfaceTheme, string> = {
  light: "bg-dot-grid-light text-[#0D0D0D]",
  white: "bg-white bg-dot-grid-light text-[#0D0D0D]",
  dark: "bg-dot-grid-dark text-white",
  "deep-blue": "bg-stripes-deep-blue text-white",
  red: "bg-dot-grid-red text-white",
};

export function SectionSurface({
  theme = "light",
  withCornerStripes = false,
  className,
  children,
  ...props
}: SectionSurfaceProps) {
  return (
    <section
      className={cn(
        "relative w-full overflow-hidden",
        SURFACE_CLASSES[theme],
        className
      )}
      {...props}
    >
      {withCornerStripes && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 -right-10 h-44 w-72 bg-stripes-diagonal-blue opacity-70"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-10 -left-10 h-44 w-72 bg-stripes-diagonal-blue opacity-70"
          />
        </>
      )}
      <div className="relative z-10">{children}</div>
    </section>
  );
}
