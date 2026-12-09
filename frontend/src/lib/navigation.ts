/** Abas da barra flutuante (SPEC): Início · Fila · Progresso · Perfil. */
export const NAV_TABS = [
  { href: "/home", label: "Início" },
  { href: "/queue", label: "Fila" },
  { href: "/progress", label: "Progresso" },
  { href: "/profile", label: "Perfil" },
] as const;

/** Rotas que pertencem a cada aba além da própria (a ficha mora no Início). */
const TAB_ALIASES: Record<string, string[]> = {
  "/home": ["/training-plan", "/session", "/punchup"],
  "/queue": ["/program"],
  "/progress": [],
  "/profile": ["/friends", "/history"],
};

/** Modo treino (Execução, Timer, Coach, Concluído; treino do PunchUp): a barra some. */
export function isWorkoutMode(pathname: string): boolean {
  return (
    pathname === "/train" ||
    pathname.startsWith("/train/") ||
    pathname === "/session/completed" ||
    pathname === "/punchup/treino"
  );
}

/** Módulo do PunchUp: o destaque troca de limão para carmim (data-module no <html>). */
export function moduleOf(pathname: string): "punchup" | "loadup" {
  return pathname === "/punchup" || pathname.startsWith("/punchup/") ? "punchup" : "loadup";
}

export function activeTab(pathname: string): string | null {
  const matches = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  for (const tab of NAV_TABS) {
    if (matches(tab.href) || (TAB_ALIASES[tab.href] ?? []).some(matches)) return tab.href;
  }
  return null;
}
