import React from "react";
import { cn } from "@/lib/utils";

interface BracketLabelProps {
  children: React.ReactNode;
  variant?: "bracket" | "comment" | "code";
  className?: string;
}

export function BracketLabel({
  children,
  variant = "bracket",
  className,
}: BracketLabelProps) {
  const formatted =
    variant === "comment"
      ? `/* ${children} */`
      : variant === "bracket"
        ? `[${children}]`
        : children;

  return (
    <span
      className={cn(
        "inline-block font-mono text-xs tracking-wider",
        variant === "bracket" && "uppercase",
        className
      )}
    >
      {formatted}
    </span>
  );
}
