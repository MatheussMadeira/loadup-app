import type { Transition } from "motion/react";

import { activeTab, NAV_TABS } from "./navigation";

/**
 * Movimento do app (motion). Tudo some com prefers-reduced-motion
 * (MotionConfig reducedMotion="user" no layout + media queries no CSS). No
 * modo treino nada passa de 200 ms: a Execução tem que responder já.
 */
export const WORKOUT_MAX_MS = 200;

/** Sheet fora do treino: mola curta, sem quicar demais. */
export const SHEET_SPRING: Transition = { type: "spring", stiffness: 420, damping: 38, mass: 0.9 };

/** Sheet no modo treino: tween de 180 ms (teto de 200 ms). */
export const SHEET_WORKOUT: Transition = { type: "tween", duration: 0.18, ease: [0.2, 0.8, 0.2, 1] };

/** Indicador deslizante da aba ativa. */
export const TAB_INDICATOR_SPRING: Transition = { type: "spring", stiffness: 500, damping: 40 };

/** A Execução (e o descanso, que mora nela): teto de 200 ms. */
export function isExecution(pathname: string): boolean {
  return pathname === "/train" || pathname.startsWith("/train/");
}

export function sheetTransition(pathname: string): Transition {
  return isExecution(pathname) ? SHEET_WORKOUT : SHEET_SPRING;
}

/** Índice da aba (para o sentido do deslize); -1 fora das abas. */
export function tabIndex(pathname: string): number {
  const tab = activeTab(pathname);
  return tab ? NAV_TABS.findIndex((t) => t.href === tab) : -1;
}

/** Raiz de uma aba (ali o deslize lateral é seguro: nada fixo na tela). */
export function isTabRoot(pathname: string): boolean {
  return NAV_TABS.some((t) => t.href === pathname);
}

/**
 * Entrada da tela ao trocar de rota: deslize + fade entre as raízes das abas
 * (no sentido da aba), só fade nas outras telas e nada na Execução.
 */
export function pageEnter(prev: string | null, next: string): { x: number; duration: number } | null {
  if (isExecution(next)) return null;
  const from = prev ? tabIndex(prev) : -1;
  const to = tabIndex(next);
  const slide = prev !== null && isTabRoot(prev) && isTabRoot(next) && from !== to && from >= 0 && to >= 0;
  return { x: slide ? (to > from ? 16 : -16) : 0, duration: 0.2 };
}

/** Duração da contagem dos números: rápida no treino, um pouco mais no resto. */
export function countDuration(pathname: string, delta: number): number {
  if (delta === 0) return 0;
  return isExecution(pathname) ? Math.min(0.18, WORKOUT_MAX_MS / 1000) : 0.6;
}
