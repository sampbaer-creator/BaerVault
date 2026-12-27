"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

export type ThemeMode = "system" | "light" | "dark";
export type AtmosphereMode = "live" | "still" | "off";
type Preferences = {
  atmosphere: AtmosphereMode;
  theme: ThemeMode;
  currency: string;
  weekStart: "monday" | "sunday";
  defaultDay: "Today" | "Tasks" | "Calendar" | "Work" | "Focus";
  showMoneyToday: boolean;
};
const defaults: Preferences = {
  theme: "system",
  atmosphere: "live",
  currency: "USD",
  weekStart: "monday",
  defaultDay: "Today",
  showMoneyToday: true,
};
type ContextValue = {
  preferences: Preferences;
  update: (next: Partial<Preferences>) => void;
  reset: () => void;
};
const PreferencesContext = createContext<ContextValue | null>(null);

export function PreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [preferences, setPreferences] = useState(defaults);
  const [storageReady, setStorageReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = localStorage.getItem("bearvault-preferences");
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<Preferences>;
          const theme = ["system", "light", "dark"].includes(parsed.theme ?? "")
            ? (parsed.theme as ThemeMode)
            : defaults.theme;
          const currency = ["USD", "CAD", "EUR", "GBP"].includes(
            parsed.currency ?? "",
          )
            ? parsed.currency!
            : defaults.currency;
          const atmosphere = ["live", "still", "off"].includes(
            parsed.atmosphere ?? "",
          )
            ? parsed.atmosphere!
            : defaults.atmosphere;
          setPreferences({
            ...defaults,
            currency,
            theme,
            atmosphere,
            weekStart: parsed.weekStart === "sunday" ? "sunday" : "monday",
            defaultDay: [
              "Today",
              "Tasks",
              "Calendar",
              "Work",
              "Focus",
            ].includes(parsed.defaultDay ?? "")
              ? parsed.defaultDay!
              : defaults.defaultDay,
            showMoneyToday: parsed.showMoneyToday !== false,
          });
        }
      } catch {}
      setStorageReady(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!storageReady) return;
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      const resolvedTheme =
        preferences.theme === "system"
          ? media.matches
            ? "dark"
            : "light"
          : preferences.theme;
      root.dataset.theme = resolvedTheme;
      root.style.colorScheme = resolvedTheme;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute(
          "content",
          resolvedTheme === "dark" ? "#18211e" : "#f7f3ed",
        );
    };
    applyTheme();
    media.addEventListener("change", applyTheme);
    delete root.dataset.palette;
    delete root.dataset.density;
    delete root.dataset.motion;
    root.dataset.atmosphere = preferences.atmosphere;
    try {
      localStorage.setItem(
        "bearvault-preferences",
        JSON.stringify(preferences),
      );
    } catch {
      /* Private browsing can disable persistence. */
    }
    return () => media.removeEventListener("change", applyTheme);
  }, [preferences, storageReady]);
  const value = useMemo(
    () => ({
      preferences,
      update: (next: Partial<Preferences>) =>
        setPreferences((current) => ({ ...current, ...next })),
      reset: () => setPreferences(defaults),
    }),
    [preferences],
  );
  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}
export function usePreferences() {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error("PreferencesProvider is missing.");
  return value;
}
export function useCurrencyFormatter() {
  const { preferences } = usePreferences();
  return useMemo(
    () =>
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: preferences.currency,
      }),
    [preferences.currency],
  );
}
