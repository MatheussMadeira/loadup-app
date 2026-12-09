import type { TrainingSession } from "@/types/trainingSession";

import { isLocalSessionId } from "./localSession";
import { isWorkoutMode } from "./navigation";

/**
 * Treino de hoje em andamento: começou (cronômetro rodando, séries
 * registradas, início marcado ou treino do programa escolhido) e não terminou.
 * Vale também para a sessão local, iniciada sem rede. Usado pelo botão
 * flutuante e para trocar "Começar" por "Continuar" no Início e na Fila.
 */
export function workoutInProgress(session: TrainingSession | null | undefined, today: string): boolean {
  if (!session || session.date.slice(0, 10) !== today) return false;
  if (session.status === "completed" || session.status === "skipped") return false;
  return (
    session.status === "active" ||
    (session.records?.length ?? 0) > 0 ||
    Boolean(session.startedAt) ||
    Boolean(session.workoutId) ||
    isLocalSessionId(session._id)
  );
}

/** Tempo de treino em segundos (o servidor conta até a pausa; depois soma o trecho atual). */
export function workoutElapsedSeconds(session: TrainingSession | null | undefined, now: number): number {
  if (!session) return 0;
  const base = session.activeSeconds ?? 0;
  // Sessão local (sem rede): o servidor ainda não conta; estima desde a criação.
  if (isLocalSessionId(session._id) && !base) {
    const since = new Date(session.startedAt ?? session.createdAt).getTime();
    return Number.isFinite(since) ? Math.max(0, Math.floor((now - since) / 1000)) : 0;
  }
  if (session.status !== "active" || !session.lastResumedAt) return base;
  const extra = Math.floor((now - new Date(session.lastResumedAt).getTime()) / 1000);
  return base + Math.max(0, extra);
}

/** "12:05" ou "1:02:09". */
export function formatElapsed(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mmss = `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return h > 0 ? `${h}:${mmss}` : mmss;
}

/** Telas onde o botão flutuante não aparece (o próprio treino e a conclusão). */
export function hidesFloatingWorkout(pathname: string): boolean {
  return isWorkoutMode(pathname);
}

export type StartDecision = "start" | "continue" | "blocked";

/**
 * Tocar em começar um treino com outro já em andamento hoje: o mesmo treino
 * continua; outro fica bloqueado até concluir (um treino por vez no dia).
 */
export function startDecision(running: Pick<TrainingSession, "workoutId"> | null | undefined, workoutId: string): StartDecision {
  if (!running) return "start";
  return !running.workoutId || running.workoutId === workoutId ? "continue" : "blocked";
}
