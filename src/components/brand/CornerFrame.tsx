import React from "react";
import { cn } from "@/lib/utils";

interface CornerFrameProps {
  children: React.ReactNode;
  className?: string;
  color?: "dark" | "light" | "red";
  size?: "sm" | "md";
}

/**
 * Four L-shaped corner brackets framing an icon or active blueprint node.
 */
export function CornerFrame({
  children,
  className,
  color = "dark",
  size = "md",
}: CornerFrameProps) {
  const tickColor =
    color === "light"
      ? "border-white"
      : color === "red"
        ? "border-[#EE3834]"
        : "border-[#0D0D0D]";

  const tickSize = size === "sm" ? "size-1.5" : "size-2.5";

  return (
    <div
      className={cn(
        "relative inline-flex w-fit self-start items-center justify-center",
        size === "sm" ? "p-1.5" : "p-3",
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn("pointer-events-none absolute top-0 left-0 border-t-[1.5px] border-l-[1.5px]", tickSize, tickColor)}
      />
      <span
        aria-hidden="true"
        className={cn("pointer-events-none absolute top-0 right-0 border-t-[1.5px] border-r-[1.5px]", tickSize, tickColor)}
      />
      <span
        aria-hidden="true"
        className={cn("pointer-events-none absolute bottom-0 left-0 border-b-[1.5px] border-l-[1.5px]", tickSize, tickColor)}
      />
      <span
        aria-hidden="true"
        className={cn("pointer-events-none absolute bottom-0 right-0 border-b-[1.5px] border-r-[1.5px]", tickSize, tickColor)}
      />
      {children}
    </div>
  );
}
