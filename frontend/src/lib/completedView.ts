import { formatNumberBR } from "./execution";
import { isWorkSet } from "./seriesTypes";
import type { LoggedSet, SessionProgramContext, SessionRatings } from "@/types";
import type { ProgressPoint } from "@/types/insights";

const WEEKDAYS = ["DOMINGO", "SEGUNDA", "TERÇA", "QUARTA", "QUINTA", "SEXTA", "SÁBADO"];
const MONTHS = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

/** "TERÇA · 8 DEZ" (eyebrow da tela de concluído). */
export function completedDateLabel(now: Date): string {
  return `${WEEKDAYS[now.getDay()]} · ${now.getDate()} ${MONTHS[now.getMonth()]}`;
}

/** Duração em minutos inteiros a partir do tempo ativo (null sem dado). */
export function durationMinutes(activeSeconds: number | undefined | null): number | null {
  if (typeof activeSeconds !== "number" || activeSeconds <= 0) return null;
  return Math.max(1, Math.round(activeSeconds / 60));
}

export function workSetCount(records: LoggedSet[] | undefined): number {
  return (records ?? []).filter((r) => isWorkSet(r.seriesType)).length;
}

export interface RirSummary {
  /** Média arredondada para inteiro (o seletor é inteiro). */
  value: number;
  /** "média, no alvo" / "média, acima do alvo" / "média". */
  caption: string;
  tone: "brand" | "warn" | "muted";
}

/**
 * RIR médio das séries de trabalho com RIR anotado. Comparado com a faixa da
 * semana: dentro = no alvo; RIR maior que o alvo = folga demais (acima);
 * menor = passou do alvo (abaixo).
 */
export function rirSummary(
  records: LoggedSet[] | undefined,
  program: Pick<SessionProgramContext, "rirMin" | "rirMax"> | null | undefined,
): RirSummary | null {
  const values = (records ?? [])
    .filter((r) => isWorkSet(r.seriesType) && typeof r.rirActual === "number")
    .map((r) => r.rirActual as number);
  if (!values.length) return null;
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  const value = Math.round(avg);
  const min = program?.rirMin ?? null;
  const max = program?.rirMax ?? min;
  if (min === null || max === null) return { value, caption: "média", tone: "muted" };
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  if (avg < lo - 0.5) return { value, caption: "média, abaixo do alvo", tone: "warn" };
  if (avg > hi + 0.5) return { value, caption: "média, acima do alvo", tone: "warn" };
  return { value, caption: "média, no alvo", tone: "brand" };
}

export interface NewRecord {
  exerciseName: string;
  weight: number;
  reps: number;
  /** "28 kg × 6" */
  label: string;
}

type BestSet = { weight: number; reps: number };

const beats = (a: BestSet, b: BestSet | null) =>
  !b || a.weight > b.weight || (a.weight === b.weight && a.reps > b.reps);

/**
 * Recorde novo: a melhor série desta sessão supera a melhor de todas as
 * sessões anteriores do exercício. A primeira vez num exercício não conta
 * (não há o que superar). Entre vários, fica o de maior carga.
 */
export function findNewRecord(
  sessionId: string,
  progress: Array<{ exerciseName: string; sessions: ProgressPoint[] }>,
): NewRecord | null {
  let found: NewRecord | null = null;
  for (const { exerciseName, sessions } of progress) {
    const today = sessions.find((s) => s.sessionId === sessionId);
    if (!today?.bestSet || today.bestSet.weight <= 0) continue;
    let previous: BestSet | null = null;
    for (const s of sessions) {
      if (s.sessionId === sessionId || !s.bestSet) continue;
      if (beats(s.bestSet, previous)) previous = s.bestSet;
    }
    if (!previous || !beats(today.bestSet, previous)) continue;
    if (!found || today.bestSet.weight > found.weight) {
      found = {
        exerciseName,
        weight: today.bestSet.weight,
        reps: today.bestSet.reps,
        label: `${formatNumberBR(today.bestSet.weight)} kg × ${today.bestSet.reps}`,
      };
    }
  }
  return found;
}

export interface CheckInState {
  effort: number | null;
  sleep: number | null;
  boxing: number | null;
  /** Houve boxe desde o último treino: só então a nota do boxe vale. */
  hadBoxing: boolean;
}

/** Só as notas mexidas; a do boxe só com o boxe marcado. */
export function ratingsToSend(state: CheckInState): SessionRatings {
  const out: SessionRatings = {};
  if (state.effort !== null) out.effort = state.effort;
  if (state.sleep !== null) out.sleep = state.sleep;
  if (state.hadBoxing && state.boxing !== null) out.boxing = state.boxing;
  return out;
}

/** "Ver o resumo" do Início abre a conclusão em modo leitura. */
export const COMPLETED_REVIEW_PATH = "/session/completed?resumo=1";

/**
 * Tela de conclusão: logo depois do treino, "Finalizar treino" com o
 * check-in; revendo um treino já finalizado, só "Fechar", com as notas
 * editáveis apenas se ainda não foram dadas.
 */
export function completedPageMode(input: {
  review: boolean;
  isProgram: boolean;
  ratings?: SessionRatings | null;
}): { primaryLabel: string; showCheckIn: boolean } {
  const rated = ["effort", "sleep", "boxing"].some(
    (k) => typeof (input.ratings as Record<string, unknown> | null | undefined)?.[k] === "number",
  );
  if (!input.review) return { primaryLabel: "Finalizar treino", showCheckIn: input.isProgram };
  return { primaryLabel: "Fechar", showCheckIn: input.isProgram && !rated };
}
