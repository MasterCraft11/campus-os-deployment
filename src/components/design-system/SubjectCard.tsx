"use client";

import React from "react";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SubjectCardProps {
  headerLabel?: string;
  subjectName: string;
  subjectCode: string;
  percentage: number;
  statusLine: string;
  graphic?: React.ReactNode;
  onPrev?: () => void;
  onNext?: () => void;
  className?: string;
}

/**
 * Trading-card style subject widget inspired by [SKILLS & !SKILLS].
 * Sharp 0px card: white header, #3051A1 royal blue divider band,
 * coral-red or clean surface body, 5-star/percentage indicator, and status footer.
 */
export function SubjectCard({
  headerLabel = "SUBJECT",
  subjectName,
  subjectCode,
  percentage,
  statusLine,
  graphic,
  onPrev,
  onNext,
  className,
}: SubjectCardProps) {
  const isLow = percentage < 75;
  const filledStars = Math.max(1, Math.min(5, Math.round((percentage / 100) * 5)));

  return (
    <div
      className={cn(
        "flex w-full max-w-[340px] flex-col border border-[#0D0D0D] bg-white text-[#0D0D0D] shadow-[8px_8px_0px_rgba(13,13,13,0.18)]",
        className
      )}
    >
      {/* Top white header */}
      <div className="flex items-center justify-between px-4 py-3">
        <span className="font-mono text-[10px] font-medium uppercase tracking-widest text-[#6B7280]">
          {subjectCode}
        </span>
        <span className="font-display text-xs font-bold uppercase tracking-widest">
          {headerLabel}
        </span>
        <span
          className={cn(
            "font-mono text-[11px] font-bold",
            isLow ? "text-[#EE3834]" : "text-[#3051A1]"
          )}
        >
          {percentage}%
        </span>
      </div>

      {/* Royal blue structural band */}
      <div className="h-2.5 w-full bg-[#3051A1]" />

      {/* Center body */}
      <div className="relative flex flex-col items-center justify-between gap-5 bg-[#FA4654] px-5 py-6 text-white">
        <h3 className="text-center font-display text-xl font-bold uppercase tracking-wide">
          {subjectName}
        </h3>

        <div className="flex w-full items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Previous subject"
            onClick={onPrev}
            disabled={!onPrev}
            className="inline-flex size-8 items-center justify-center text-[#0D0D0D] transition-transform hover:scale-110 disabled:opacity-30"
          >
            <ChevronLeft className="size-6 fill-[#0D0D0D]" />
          </button>

          <div className="flex size-28 items-center justify-center border border-white/25 bg-[#0D0D0D]/15">
            {graphic ?? (
              <span className="font-display text-3xl font-bold tracking-wider">
                {percentage}%
              </span>
            )}
          </div>

          <button
            type="button"
            aria-label="Next subject"
            onClick={onNext}
            disabled={!onNext}
            className="inline-flex size-8 items-center justify-center text-[#0D0D0D] transition-transform hover:scale-110 disabled:opacity-30"
          >
            <ChevronRight className="size-6 fill-[#0D0D0D]" />
          </button>
        </div>

        {/* 5-star indicator */}
        <div className="flex items-center gap-1.5" aria-label={`${filledStars} of 5 rating`}>
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={cn(
                "size-5",
                i < filledStars
                  ? "fill-[#2976FC] text-[#2976FC]"
                  : "fill-[#0D0D0D]/25 text-[#0D0D0D]/25"
              )}
            />
          ))}
        </div>
      </div>

      {/* Bottom royal blue structural band */}
      <div className="h-2.5 w-full bg-[#3051A1]" />

      {/* White status footer */}
      <div className="px-4 py-3 text-center">
        <p
          className={cn(
            "font-display text-xs font-bold uppercase tracking-wider",
            isLow ? "text-[#EE3834]" : "text-[#0D0D0D]"
          )}
        >
          {statusLine}
        </p>
      </div>
    </div>
  );
}
