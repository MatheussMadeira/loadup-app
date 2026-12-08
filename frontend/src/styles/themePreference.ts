import type { ThemeMode, ThemePreference } from "./theme";

export const THEME_KEY = "loadup_theme";
/** Chave antiga ("light" | "dark"), lida uma vez para não perder a escolha de quem já usava. */
export const LEGACY_THEME_KEY = "loadup_theme_mode";

export function readThemePreference(storage: Pick<Storage, "getItem">): ThemePreference {
  try {
    const value = storage.getItem(THEME_KEY) ?? storage.getItem(LEGACY_THEME_KEY);
    return value === "light" || value === "system" || value === "dark" ? value : "dark";
  } catch {
    return "dark";
  }
}

export function resolveTheme(preference: ThemePreference, systemLight: boolean): ThemeMode {
  if (preference === "system") return systemLight ? "light" : "dark";
  return preference;
}

/**
 * Script do <head>: aplica o data-theme antes da primeira pintura (sem
 * piscar). Mesma regra de readThemePreference/resolveTheme, em JS puro.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var s=localStorage,v=s.getItem(${JSON.stringify(THEME_KEY)})||s.getItem(${JSON.stringify(
  LEGACY_THEME_KEY,
)});if(v!=="light"&&v!=="system")v="dark";if(v==="system")v=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.setAttribute("data-theme",v);}catch(e){document.documentElement.setAttribute("data-theme","dark");}})();`;
