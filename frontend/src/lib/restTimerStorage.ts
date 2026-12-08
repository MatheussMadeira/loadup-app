/**
 * Descanso em andamento salvo no localStorage (I9). Se o iOS descarta o PWA
 * em segundo plano (comum com a tela bloqueada), o estado do React some; ao
 * reabrir, o timer volta daqui.
 */

export const REST_TIMER_STORAGE_KEY = "loadup:restTimer";

/** Descanso que acabou há mais que isso não merece aviso ao reabrir. */
export const ENDED_NOTICE_MAX_AGE_MS = 10 * 60_000;

export interface StoredRestTimer<Next = unknown> {
  targetTime: number;
  restDuration: number;
  nextExercise: Next | null;
  /** targetTime do ciclo cujo push já foi agendado (null se não foi). */
  pushScheduledFor: number | null;
}

export type RestoredRestTimer<Next = unknown> =
  | { kind: "running"; timer: StoredRestTimer<Next> }
  | { kind: "ended"; endedAgoSeconds: number }
  | null;

function isStored(value: unknown): value is StoredRestTimer {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.targetTime === "number" &&
    Number.isFinite(v.targetTime) &&
    typeof v.restDuration === "number" &&
    v.restDuration > 0
  );
}

export function saveRestTimer(timer: StoredRestTimer): void {
  try {
    window.localStorage.setItem(REST_TIMER_STORAGE_KEY, JSON.stringify(timer));
  } catch {
    // Sem storage (modo privado cheio etc.): o timer só não sobrevive ao descarte.
  }
}

export function clearRestTimer(): void {
  try {
    window.localStorage.removeItem(REST_TIMER_STORAGE_KEY);
  } catch {
    // idem
  }
}

/**
 * Lê o descanso salvo e decide o que fazer ao abrir o app. Sempre limpa o
 * que já acabou, para o aviso de "encerrado" aparecer uma vez só.
 */
export function restoreRestTimer<Next = unknown>(now = Date.now()): RestoredRestTimer<Next> {
  let raw: string | null = null;
  let parsed: unknown = null;
  try {
    raw = window.localStorage.getItem(REST_TIMER_STORAGE_KEY);
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    parsed = null;
  }
  if (!isStored(parsed)) {
    if (raw !== null) clearRestTimer();
    return null;
  }
  const timer: StoredRestTimer<Next> = {
    targetTime: parsed.targetTime,
    restDuration: parsed.restDuration,
    nextExercise: (parsed.nextExercise ?? null) as Next | null,
    pushScheduledFor: typeof parsed.pushScheduledFor === "number" ? parsed.pushScheduledFor : null,
  };
  // Um descanso tem no máximo 1 h (teto do backend): mais longe que isso no
  // futuro é relógio adulterado ou lixo.
  if (timer.targetTime - now > timer.restDuration * 1000 + 60_000) {
    clearRestTimer();
    return null;
  }
  if (timer.targetTime > now) return { kind: "running", timer };

  clearRestTimer();
  const endedAgoMs = now - timer.targetTime;
  if (endedAgoMs > ENDED_NOTICE_MAX_AGE_MS) return null;
  return { kind: "ended", endedAgoSeconds: Math.round(endedAgoMs / 1000) };
}

/** "45 s", "2 min", "2 min 5 s". */
export function formatEndedAgo(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  return sec ? `${min} min ${sec} s` : `${min} min`;
}

/** Segundos antes do fim em que, com o app visível, o push é cancelado (I10). */
export const PUSH_EARLY_CANCEL_SECONDS = 3;
