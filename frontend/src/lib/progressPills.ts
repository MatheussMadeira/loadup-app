import type { HistorySession } from "@/types/insights";

import { isWorkSet } from "./seriesTypes";

export interface ExercisePill {
  key: string;
  name: string;
  exerciseId: string | null;
  isMain: boolean;
  /** Sessões com série de trabalho (ordem depois dos principais). */
  sessions: number;
}

const keyOf = (name: string, exerciseId?: string | null) => exerciseId ?? name.trim().toLowerCase();

/**
 * Pílulas do Progresso: todo exercício com série de trabalho registrada
 * (histórico), principais do programa primeiro, depois os mais feitos. Sem
 * nada registrado ainda, os exercícios do plano entram para o usuário ver o
 * que vai aparecer.
 */
export function progressPills(
  sessions: Pick<HistorySession, "exercises">[],
  planned: Array<{ name: string; exerciseId?: string | null; isMain?: boolean }>,
): ExercisePill[] {
  const main = new Set(planned.filter((p) => p.isMain).map((p) => keyOf(p.name, p.exerciseId)));
  const mainNames = new Set(planned.filter((p) => p.isMain).map((p) => p.name.trim().toLowerCase()));
  const pills = new Map<string, ExercisePill>();

  for (const session of sessions) {
    for (const e of session.exercises ?? []) {
      const sets = Array.isArray(e.sets) ? e.sets : [];
      if (!sets.some((s) => isWorkSet(s.type))) continue;
      const key = keyOf(e.name, e.exerciseId);
      const current = pills.get(key);
      if (current) current.sessions += 1;
      else
        pills.set(key, {
          key,
          name: e.name,
          exerciseId: e.exerciseId ?? null,
          isMain: main.has(key) || mainNames.has(e.name.trim().toLowerCase()),
          sessions: 1,
        });
    }
  }

  if (!pills.size) {
    for (const p of planned) {
      const key = keyOf(p.name, p.exerciseId);
      if (!pills.has(key)) pills.set(key, { key, name: p.name, exerciseId: p.exerciseId ?? null, isMain: !!p.isMain, sessions: 0 });
    }
  }

  return Array.from(pills.values()).sort(
    (a, b) => Number(b.isMain) - Number(a.isMain) || b.sessions - a.sessions || a.name.localeCompare(b.name, "pt-BR"),
  );
}

/** Busca sem acento e sem caixa. */
export function filterPills(pills: ExercisePill[], query: string): ExercisePill[] {
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const q = norm(query.trim());
  return q ? pills.filter((p) => norm(p.name).includes(q)) : pills;
}
