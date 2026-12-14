"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getTranslations, type Locale, type TranslationDictionary } from "@/lib/i18n";

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

const THEME_STORAGE_KEY = "campusos_theme_pref";

interface AppPreferencesState {
  animationsEnabled: boolean;
  readableMode: boolean;
  soundEnabled: boolean;
  locale: Locale;
  themePreference: ThemePreference;
  landingTheme: ResolvedTheme;
  t: TranslationDictionary;
  toggleAnimations: () => void;
  toggleReadableMode: () => void;
  toggleSound: () => void;
  setLocale: (locale: Locale) => void;
  setThemePreference: (theme: ThemePreference) => void;
}

const AppPreferencesContext = createContext<AppPreferencesState | undefined>(undefined);

function readPortalTheme(portal: Element): ThemePreference {
  if (portal.classList.contains("dark")) return "dark";
  if (portal.classList.contains("light")) return "light";
  return "system";
}

export function AppPreferencesProvider({ children }: { children: React.ReactNode }) {
  const [animationsEnabled, setAnimationsEnabled] = useState(true);
  const [readableMode, setReadableMode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [locale, setLocale] = useState<Locale>("en");
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>("system");

  const setThemePreference = useCallback((theme: ThemePreference) => {
    setThemePreferenceState(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      setAnimationsEnabled(false);
    }
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setAnimationsEnabled(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Load persisted landing theme & sync with Next.js DevTools Preferences -> Theme
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "light" || saved === "dark" || saved === "system") {
        setThemePreferenceState(saved);
      }
    } catch {
      // Ignore storage access errors
    }

    let classObserver: MutationObserver | null = null;
    let bodyObserver: MutationObserver | null = null;

    const attachPortalObserver = (portal: Element, initialAttach: boolean) => {
      const initialPortalTheme = readPortalTheme(portal);
      if (!initialAttach || initialPortalTheme !== "system") {
        setThemePreference(initialPortalTheme);
      }

      classObserver?.disconnect();
      classObserver = new MutationObserver(() => {
        setThemePreference(readPortalTheme(portal));
      });
      classObserver.observe(portal, {
        attributes: true,
        attributeFilter: ["class"],
      });
    };

    const existingPortal = document.querySelector("nextjs-portal");
    if (existingPortal) {
      attachPortalObserver(existingPortal, true);
    } else {
      bodyObserver = new MutationObserver(() => {
        const portal = document.querySelector("nextjs-portal");
        if (portal) {
          attachPortalObserver(portal, true);
          bodyObserver?.disconnect();
          bodyObserver = null;
        }
      });
      bodyObserver.observe(document.body, { childList: true, subtree: true });
    }

    return () => {
      classObserver?.disconnect();
      bodyObserver?.disconnect();
    };
  }, [setThemePreference]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("readable-mode", readableMode);
    root.classList.toggle("animations-off", !animationsEnabled);
    root.lang = locale;
  }, [readableMode, animationsEnabled, locale]);

  const landingTheme: ResolvedTheme = themePreference === "dark" ? "dark" : "light";

  const value: AppPreferencesState = {
    animationsEnabled,
    readableMode,
    soundEnabled,
    locale,
    themePreference,
    landingTheme,
    t: getTranslations(locale),
    toggleAnimations: () => setAnimationsEnabled((prev) => !prev),
    toggleReadableMode: () => setReadableMode((prev) => !prev),
    toggleSound: () => setSoundEnabled((prev) => !prev),
    setLocale,
    setThemePreference,
  };

  return (
    <AppPreferencesContext.Provider value={value}>
      {children}
    </AppPreferencesContext.Provider>
  );
}

export function useAppPreferences(): AppPreferencesState {
  const ctx = useContext(AppPreferencesContext);
  if (!ctx) {
    throw new Error("useAppPreferences must be used within AppPreferencesProvider");
  }
  return ctx;
}
