"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface LineupCardProps {
  index: string;
  tag: string;
  title: string;
  subtitle?: string;
  variant?: "upcoming" | "high" | "neutral";
  actionLabel?: string;
  previewText?: string;
  onClick?: () => void;
  className?: string;
}

/**
 * Sharp numbered card inspired by [EXPERIMENTS LINEUP].
 * Used both on the dark Roadmap page (blue by default, red + preview on hover)
 * and in the 2D Student Priority Board (red = High, blue = Upcoming).
 */
export function LineupCard({
  index,
  tag,
  title,
  subtitle,
  variant = "upcoming",
  actionLabel = "VIEW MODULE ▶",
  previewText,
  onClick,
  className,
}: LineupCardProps) {
  const isHigh = variant === "high";

  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={cn(
        "group relative flex min-h-[104px] flex-col justify-between border p-3.5 transition-colors duration-200",
        onClick && "cursor-pointer",
        isHigh
          ? "border-[#E44543] bg-[#E44543] text-white"
          : "border-white/15 bg-gradient-to-b from-[#0D0D0D] via-[#0D0D0D] to-[#304FBB]/85 text-white hover:border-[#E44543] hover:from-[#E44543] hover:via-[#E44543] hover:to-[#E44543]",
        className
      )}
    >
      {/* Optional hover preview card floating above */}
      {previewText && (
        <div className="pointer-events-none absolute -top-24 left-0 z-20 hidden w-48 border border-white/20 bg-[#0D0D0D] p-2.5 shadow-xl group-hover:block">
          <p className="line-clamp-2 text-[11px] leading-snug text-white/85">
            {previewText}
          </p>
          <span className="mt-2 block border-t border-white/15 pt-1.5 font-mono text-[10px] tracking-widest text-white">
            {actionLabel}
          </span>
        </div>
      )}

      <div className="flex items-start justify-between gap-2">
        <span
          className={cn(
            "font-display font-bold leading-none transition-all",
            isHigh
              ? "text-3xl text-white"
              : "text-sm text-white group-hover:text-3xl"
          )}
        >
          {index}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-wider text-white/75">
          {tag}
        </span>
      </div>

      <div className="mt-3 flex flex-col gap-0.5">
        <span className="font-display text-xs font-bold uppercase tracking-wider">
          {title}
        </span>
        {subtitle && (
          <span className="font-mono text-[10px] text-white/75">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
