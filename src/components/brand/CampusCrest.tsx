import React from "react";
import { cn } from "@/lib/utils";

interface CampusCrestProps {
  variant?: "light" | "dark";
  className?: string;
}

/**
 * Original CampusOS geometric crest logo (CM / OS).
 * Red top bracket + blue bottom bracket on light surfaces; white + red/blue accents on dark.
 */
export function CampusCrest({ variant = "light", className }: CampusCrestProps) {
  const textColor = variant === "dark" ? "#FFFFFF" : "#0D0D0D";
  const topStroke = "#EE3834";
  const bottomStroke = variant === "dark" ? "#6795FF" : "#3051A1";

  return (
    <svg
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="CampusOS Crest"
      className={cn("size-10 shrink-0", className)}
    >
      {/* Top chamfered red bracket */}
      <path
        d="M6 15V7H12L15 4H29L32 7H38V15"
        stroke={topStroke}
        strokeWidth="2.2"
        strokeLinecap="square"
      />
      {/* Bottom chamfered blue shield bracket */}
      <path
        d="M6 29V35L14 39H30L38 35V29"
        stroke={bottomStroke}
        strokeWidth="2.2"
        strokeLinecap="square"
      />
      {/* CM */}
      <text
        x="22"
        y="20.5"
        textAnchor="middle"
        fill={textColor}
        fontFamily="var(--font-chakra-petch), monospace"
        fontWeight="700"
        fontSize="11.5"
        letterSpacing="1"
      >
        CM
      </text>
      {/* OS */}
      <text
        x="22"
        y="32.5"
        textAnchor="middle"
        fill={textColor}
        fontFamily="var(--font-chakra-petch), monospace"
        fontWeight="700"
        fontSize="11.5"
        letterSpacing="1"
      >
        OS
      </text>
    </svg>
  );
}
