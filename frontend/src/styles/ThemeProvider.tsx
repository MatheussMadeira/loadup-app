"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ThemeProvider as StyledThemeProvider } from "styled-components";

import { AppTheme, buildTheme, ThemeMode, ThemePreference } from "./theme";
import { readThemePreference, resolveTheme, THEME_KEY } from "./themePreference";
import { reconcileTheme, THEME_PENDING_KEY } from "./themeSync";
import { tokenStorage } from "@/lib/tokenStorage";
import { userService } from "@/services/userService";

function storageSet(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // modo privado: vale só nesta sessão
  }
}

function storageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Salva no perfil; sem rede, fica marcada e sobe na próxima abertura. */
function pushToProfile(preference: ThemePreference) {
  if (!tokenStorage.get()) return;
  userService
    .updateProfile({ themePreference: preference })
    .then(() => {
      if (storageGet(THEME_KEY) === preference) storageSet(THEME_PENDING_KEY, null);
    })
    .catch(() => {});
}

interface ThemeContextValue {
  theme: AppTheme;
  /** Tema na tela. */
  mode: ThemeMode;
  /** Escolha do Perfil: escuro, claro ou sistema. */
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  /** Compatibilidade: alterna entre escuro e claro. */
  toggleMode: () => void;
  /** Concilia com o perfil (chamado pelo layout logado). */
  syncWithProfile: () => void;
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

  const applyLocal = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    storageSet(THEME_KEY, next);
  }, []);

  /** Escolha do usuário: aparelho na hora, perfil em seguida. */
  const setPreference = useCallback(
    (next: ThemePreference) => {
      applyLocal(next);
      storageSet(THEME_PENDING_KEY, "1");
      pushToProfile(next);
    },
    [applyLocal],
  );

  /** Ao entrar no app logado: concilia o aparelho com o perfil (uma vez). */
  const syncWithProfile = useCallback(() => {
    if (!tokenStorage.get()) return;
    userService
      .getMe()
      .then((me) => {
        const local = readThemePreference(window.localStorage);
        const action = reconcileTheme(local, storageGet(THEME_PENDING_KEY) === "1", me.themePreference);
        if (action.kind === "adopt") applyLocal(action.preference);
        else if (action.kind === "push") pushToProfile(action.preference);
        else storageSet(THEME_PENDING_KEY, null);
      })
      .catch(() => {});
  }, [applyLocal]);

  const toggleMode = useCallback(() => setPreference(mode === "dark" ? "light" : "dark"), [mode, setPreference]);

  const theme = useMemo(() => buildTheme(mode), [mode]);
  const value = useMemo<ThemeContextValue>(
    () => ({ theme, mode, preference, setPreference, toggleMode, syncWithProfile }),
    [theme, mode, preference, setPreference, toggleMode, syncWithProfile],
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
