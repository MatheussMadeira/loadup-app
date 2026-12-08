"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ThemeProvider as StyledThemeProvider } from "styled-components";

import { AppTheme, buildTheme, ThemeMode, ThemePreference } from "./theme";
import { readThemePreference, resolveTheme, THEME_KEY } from "./themePreference";

interface ThemeContextValue {
  theme: AppTheme;
  /** Tema na tela. */
  mode: ThemeMode;
  /** Escolha do Perfil: escuro, claro ou sistema. */
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  /** Compatibilidade: alterna entre escuro e claro. */
  toggleMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const systemPrefersLight = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: light)").matches;

/**
 * Tema do app (fase R). O script do <head> (app/layout.tsx) já aplicou o
 * data-theme antes da primeira pintura; aqui o estado do React acompanha,
 * salva a escolha e segue o aparelho quando a preferência é "Sistema".
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(() =>
    typeof window === "undefined" ? "dark" : readThemePreference(window.localStorage),
  );
  const [systemLight, setSystemLight] = useState<boolean>(systemPrefersLight);
  const mode = resolveTheme(preference, systemLight);

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: light)");
    if (!media) return;
    const onChange = () => setSystemLight(media.matches);
    media.addEventListener?.("change", onChange);
    return () => media.removeEventListener?.("change", onChange);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = mode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", mode === "dark" ? "#0A0A0B" : "#F2F2EE");
  }, [mode]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // modo privado: vale só nesta sessão
    }
  }, []);

  const toggleMode = useCallback(() => setPreference(mode === "dark" ? "light" : "dark"), [mode, setPreference]);

  const theme = useMemo(() => buildTheme(mode), [mode]);
  const value = useMemo<ThemeContextValue>(
    () => ({ theme, mode, preference, setPreference, toggleMode }),
    [theme, mode, preference, setPreference, toggleMode],
  );

  return (
    <ThemeContext.Provider value={value}>
      <StyledThemeProvider theme={theme}>{children}</StyledThemeProvider>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}

export const useAppTheme = useTheme;
