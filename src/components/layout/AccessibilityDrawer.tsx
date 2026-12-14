"use client";

import React, { useState } from "react";
import { Accessibility, X } from "lucide-react";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import { cn } from "@/lib/utils";

/**
 * Floating right-edge accessibility button & slide-out drawer.
 */
export function AccessibilityDrawer() {
  const [open, setOpen] = useState(false);
  const {
    animationsEnabled,
    readableMode,
    soundEnabled,
    locale,
    themePreference,
    t,
    toggleAnimations,
    toggleReadableMode,
    toggleSound,
    setLocale,
    setThemePreference,
  } = useAppPreferences();

  return (
    <>
      <button
        type="button"
        aria-label="Open accessibility settings"
        onClick={() => setOpen(true)}
        className="fixed top-1/2 right-0 z-40 flex size-9 -translate-y-1/2 items-center justify-center border border-white/30 bg-[#0D0D0D] text-white transition-colors hover:bg-[#EE3834]"
      >
        <Accessibility className="size-4" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          onClick={() => setOpen(false)}
        >
          <aside
            aria-label="Accessibility preferences"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-80 flex-col justify-between border-l border-black/15 bg-[#FDFDFD] p-6 text-[#0D0D0D] shadow-2xl"
          >
            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between border-b border-black/15 pb-4">
                <span className="font-mono text-xs font-bold uppercase tracking-widest">
                  [{t.accessibility.title}]
                </span>
                <button
                  type="button"
                  aria-label="Close accessibility settings"
                  onClick={() => setOpen(false)}
                  className="inline-flex size-8 items-center justify-center border border-black/20 hover:bg-[#0D0D0D] hover:text-white"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="flex flex-col gap-3">
                <ToggleRow
                  label={t.accessibility.animations}
                  active={animationsEnabled}
                  onLabel={t.accessibility.on}
                  offLabel={t.accessibility.off}
                  onClick={toggleAnimations}
                />
                <ToggleRow
                  label={t.accessibility.readableMode}
                  active={readableMode}
                  onLabel={t.accessibility.on}
                  offLabel={t.accessibility.off}
                  onClick={toggleReadableMode}
                />
                <ToggleRow
                  label={t.accessibility.sound}
                  active={soundEnabled}
                  onLabel={t.accessibility.on}
                  offLabel={t.accessibility.off}
                  onClick={toggleSound}
                />

                <div className="flex items-center justify-between border border-black/15 bg-white p-3">
                  <span className="font-mono text-xs font-medium uppercase">
                    {t.accessibility.theme}
                  </span>
                  <div className="flex border border-black/20">
                    {(["system", "light", "dark"] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setThemePreference(mode)}
                        className={cn(
                          "px-2 py-1 font-mono text-[10px] font-bold uppercase",
                          themePreference === mode
                            ? mode === "dark"
                              ? "bg-[#9333EA] text-white"
                              : "bg-[#0D0D0D] text-white"
                            : "bg-white text-[#0D0D0D]"
                        )}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between border border-black/15 bg-white p-3">
                  <span className="font-mono text-xs font-medium uppercase">
                    {t.accessibility.language}
                  </span>
                  <div className="flex border border-black/20">
                    <button
                      type="button"
                      onClick={() => setLocale("en")}
                      className={cn(
                        "px-2.5 py-1 font-mono text-[11px] font-bold uppercase",
                        locale === "en" ? "bg-[#0D0D0D] text-white" : "bg-white text-[#0D0D0D]"
                      )}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => setLocale("hi")}
                      className={cn(
                        "px-2.5 py-1 font-mono text-[11px] font-bold uppercase",
                        locale === "hi" ? "bg-[#EE3834] text-white" : "bg-white text-[#0D0D0D]"
                      )}
                    >
                      HI
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <p className="font-mono text-[11px] text-[#6B7280]">
              /* a11y.preferences = persisted; */
            </p>
          </aside>
        </div>
      )}
    </>
  );
}

function ToggleRow({
  label,
  active,
  onLabel,
  offLabel,
  onClick,
}: {
  label: string;
  active: boolean;
  onLabel: string;
  offLabel: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between border border-black/15 bg-white p-3 text-left transition-colors hover:border-[#0D0D0D]"
    >
      <span className="font-mono text-xs font-medium uppercase">{label}</span>
      <span
        className={cn(
          "px-2 py-0.5 font-mono text-[11px] font-bold uppercase",
          active ? "bg-[#3051A1] text-white" : "bg-black/10 text-[#0D0D0D]"
        )}
      >
        {active ? onLabel : offLabel}
      </span>
    </button>
  );
}
