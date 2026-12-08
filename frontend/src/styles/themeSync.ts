import type { ThemePreference } from "./theme";

/** Marca uma escolha feita no aparelho que ainda não chegou ao perfil (sem rede). */
export const THEME_PENDING_KEY = "loadup_theme_pending";

export type ThemeSyncAction =
  | { kind: "push"; preference: ThemePreference }
  | { kind: "adopt"; preference: ThemePreference }
  | { kind: "none" };

/**
 * Quem vence entre o aparelho e o perfil ao abrir o app: uma escolha local
 * ainda não enviada sobe; senão o perfil manda (a troca feita em outro
 * aparelho chega aqui).
 */
export function reconcileTheme(
  local: ThemePreference,
  pending: boolean,
  server: ThemePreference | undefined,
): ThemeSyncAction {
  if (pending) return server === local ? { kind: "none" } : { kind: "push", preference: local };
  if (server && server !== local) return { kind: "adopt", preference: server };
  return { kind: "none" };
}
