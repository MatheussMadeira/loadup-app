import type { CycleSegment } from "@/components/ui/CycleStrip";
import type { Exercise } from "@/types";
import type { CycleInfo, HistorySession, QueueItem } from "@/types/insights";

import { measureOf } from "./program";

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "Terça, 8 de dezembro". */
export function dateLabel(now: Date): string {
  return `${WEEKDAYS[now.getDay()]}, ${now.getDate()} de ${MONTHS[now.getMonth()]}`;
}

/** Mesma regra do backend (workoutLabel): rótulo salvo, senão a letra do nome. */
export function workoutLetter(workout: { name: string; label?: string | null }): string {
  if (workout.label && workout.label.trim()) return workout.label.trim();
  const words = workout.name.trim().split(/\s+/).filter(Boolean);
  const last = words[words.length - 1] ?? "";
  if (words.length > 1 && last.length <= 3) return last.toUpperCase();
  return (words[0]?.[0] ?? "?").toUpperCase();
}

/** "4×5–6", "3×45 s", "4×5/lado", "3 voltas". */
export function compactSeries(exercise: Pick<Exercise, "series" | "groupId" | "rounds">): string {
  if (exercise.groupId && exercise.rounds) return `${exercise.rounds} voltas`;
  const work = exercise.series.filter((s) => s.type !== "warmup");
  const list = work.length ? work : exercise.series;
  const first = list[0];
  if (!first) return "";
  const measure = measureOf(first);
  let target: string;
  if (measure === "time") target = `${first.durationSec} s`;
  else if (measure === "distance") target = `${first.distanceM} m`;
  else target = first.repsMin === first.repsMax ? `${first.repsMin}` : `${first.repsMin}–${first.repsMax}`;
  return `${list.length}×${target}${first.perSide ? "/lado" : ""}`;
}

/**
 * Duração estimada: cada série ~40 s de execução mais o descanso do plano
 * (75 s quando não há). Arredonda para 5 min.
 */
export function estimateMinutes(exercises: Pick<Exercise, "series">[]): number {
  const seconds = exercises.reduce(
    (acc, ex) => acc + ex.series.reduce((a, s) => a + 40 + (s.restTime ?? 75), 0),
    0,
  );
  return Math.max(5, Math.round(seconds / 60 / 5) * 5);
}

/** Segmentos da faixa do ciclo (feitas, atual, futuras; deload listrado). */
export function cycleSegments(cycle: Pick<CycleInfo, "week" | "cycleWeeks" | "deloadWeek">): CycleSegment[] {
  return Array.from({ length: cycle.cycleWeeks }, (_, i) => {
    const week = i + 1;
    return {
      state: week < cycle.week ? "done" : week === cycle.week ? "current" : "future",
      deload: cycle.deloadWeek === week,
    };
  });
}

export function rirLabel(cycle: Pick<CycleInfo, "rirMin" | "rirMax">): string | null {
  if (cycle.rirMin === null && cycle.rirMax === null) return null;
  if (cycle.rirMin === cycle.rirMax || cycle.rirMax === null) return `RIR ${cycle.rirMin}`;
  if (cycle.rirMin === null) return `RIR ${cycle.rirMax}`;
  return `RIR ${cycle.rirMin}–${cycle.rirMax}`;
}

/**
 * "1 de 3 treinos da semana · deload em 8 treinos · próximo ciclo começa com
 * mais carga". A semana do programa anda pelos treinos (uma volta da fila).
 */
export function deloadLine(
  cycle: Pick<CycleInfo, "deload" | "daysUntilDeload" | "incrementMain" | "sessionsUntilDeload" | "weekSessionsDone" | "weekSessions">,
): string {
  const parts: string[] = [];
  if (cycle.weekSessions) parts.push(`${cycle.weekSessionsDone ?? 0} de ${cycle.weekSessions} treinos da semana`);
  if (cycle.deload) {
    const line = [...parts, "semana de deload: mesma carga, menos séries"].join(" · ");
    return line.charAt(0).toUpperCase() + line.slice(1);
  }
  const left = cycle.sessionsUntilDeload;
  if (left !== undefined && left !== null) {
    parts.push(left === 1 ? "deload no próximo treino" : `deload em ${left} treinos`);
  } else if (cycle.daysUntilDeload !== null) {
    parts.push(cycle.daysUntilDeload === 1 ? "Deload amanhã" : `Deload em ${cycle.daysUntilDeload} dias`);
  }
  parts.push(cycle.incrementMain ? "começo de ciclo: principais com mais carga" : "próximo ciclo começa com mais carga");
  const line = parts.join(" · ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** "ontem", "hoje", "há 3 dias", "segunda". */
export function relativeDay(day: string, today: string): string {
  const d = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
  const t = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10));
  const diff = Math.round((t - d) / 86_400_000);
  if (diff <= 0) return "hoje";
  if (diff === 1) return "ontem";
  if (diff < 7) return `há ${diff} dias`;
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

/** Card da última sessão: título, resumo e notas de boxe e sono. */
export function lastSessionView(session: HistorySession, today: string) {
  const name = session.workoutName ? `Treino ${workoutLetter({ name: session.workoutName })}` : "Treino da ficha";
  const exercises = session.exercises.length;
  const notes: string[] = [];
  if (session.ratings?.boxing !== undefined) notes.push(`Boxe ${session.ratings.boxing}`);
  if (session.ratings?.sleep !== undefined) notes.push(`Sono ${session.ratings.sleep}`);
  return {
    title: `${name} · ${relativeDay(session.day, today)}`,
    summary: `${exercises} ${exercises === 1 ? "exercício" : "exercícios"} · ${session.totalSets} séries`,
    notes,
  };
}

/** Linha da fila no card da Fila/Início: "Feito ontem · 7 exercícios". */
export function queueStatusLine(item: QueueItem, exercises: number | undefined, today: string): string {
  const count = exercises !== undefined ? `${exercises} ${exercises === 1 ? "exercício" : "exercícios"}` : null;
  if (item.state === "done" && item.lastDoneAt) {
    return [`Feito ${relativeDay(item.lastDoneAt.slice(0, 10), today)}`, count].filter(Boolean).join(" · ");
  }
  if (item.state === "blocked" && item.reason) return item.reason;
  if (item.state === "optional") return ["Opcional", count, "se sobrar energia"].filter(Boolean).join(" · ");
  return count ?? "";
}

/**
 * Treino em andamento: "série 3 de 4 no exercício 3" (primeiro exercício com
 * série pendente, na ordem do plano).
 */
export function inProgressLine(
  exercises: Pick<Exercise, "name" | "series">[],
  records: Array<{ exerciseName: string; seriesOrder: number }> | undefined,
): string | null {
  if (!records?.length) return null;
  for (let i = 0; i < exercises.length; i++) {
    const ex = exercises[i];
    const done = ex.series.filter((_, s) => records.some((r) => r.exerciseName === ex.name && r.seriesOrder === s + 1)).length;
    if (done < ex.series.length) return `série ${done + 1} de ${ex.series.length} no exercício ${i + 1}`;
  }
  return "todas as séries feitas";
}

/** Regras de descanso do programa em texto: "C só 48 h depois do A". */
export function restRuleLines(
  rules: Array<{ workoutIds: string[]; minHours: number }>,
  names: Map<string, string>,
): string[] {
  return rules
    .filter((r) => r.workoutIds.length >= 2)
    .map((r) => {
      const labels = r.workoutIds.map((id) => names.get(id) ?? "?");
      return `${labels.join(" e ")}: pelo menos ${r.minHours} h entre um e outro`;
    });
}

/** Número no sino (restaurado do app anterior): "", "1"…"9" ou "9+". */
export function unreadBadge(count: number): string {
  if (!count || count < 1) return "";
  return count > 9 ? "9+" : String(count);
}

/** Sequência de semanas com treino no cabeçalho do Início (restaurada); null sem sequência. */
export function streakLine(weeks: number | null | undefined): string | null {
  if (!weeks || weeks < 1) return null;
  return weeks === 1 ? "1 semana seguida treinando" : `${weeks} semanas seguidas treinando`;
}
