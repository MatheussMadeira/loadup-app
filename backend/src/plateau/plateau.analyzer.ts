import { Injectable } from '@nestjs/common';
import { pickSuggestion } from './constants/suggestions';

export interface SessionSnapshot {
  exerciseName: string;
  /**
   * Agrupamento por exercício (fase 2): o exerciseId quando existe, senão o
   * nome normalizado. Sem key, agrupa pelo nome exato, como antes.
   */
  key?: string;
  dayOfWeek: string;
  date: Date;
  weight: number;
  reps: number;
}

export interface PlateauAnalysisResult {
  exerciseName: string;
  dayOfWeek: string;
  isInPlateau: boolean;
  consecutiveCount: number;
  suggestion: string | null;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * A melhor série de trabalho de cada sessão (identificada pela data, que é
 * única por usuário): a de maior carga e, no empate, a de mais repetições.
 */
function bestSetPerSession(sets: SessionSnapshot[]): SessionSnapshot[] {
  const bySession = new Map<number, SessionSnapshot>();
  for (const set of sets) {
    const key = set.date.getTime();
    const best = bySession.get(key);
    if (
      !best ||
      set.weight > best.weight ||
      (set.weight === best.weight && set.reps > best.reps)
    ) {
      bySession.set(key, set);
    }
  }
  return [...bySession.values()];
}

@Injectable()
export class PlateauAnalyzer {
  analyze(snapshots: SessionSnapshot[]): PlateauAnalysisResult[] {
    const exerciseMap = new Map<string, SessionSnapshot[]>();

    for (const snap of snapshots) {
      if (snap.weight == null || snap.reps == null) continue;
      const key = snap.key ?? snap.exerciseName;
      const existing = exerciseMap.get(key) ?? [];
      existing.push(snap);
      exerciseMap.set(key, existing);
    }

    const results: PlateauAnalysisResult[] = [];

    for (const sets of exerciseMap.values()) {
      // I18: um ponto por sessão. Antes cada série contava como uma sessão, e
      // as 4 séries iguais de um mesmo treino (o 4x5 que o plano pede) já
      // davam "platô" no primeiro dia.
      const entries = bestSetPerSession(sets);
      entries.sort((a, b) => b.date.getTime() - a.date.getTime());

      const tuples = entries.map((e) => ({ weight: e.weight, reps: e.reps }));
      const dayOfWeek = entries[0].dayOfWeek;
      // O nome mais recente identifica o alerta (é o que o usuário vê hoje).
      const exerciseName = entries[0].exerciseName;

      let consecutiveCount = 1;
      while (
        consecutiveCount < tuples.length &&
        tuples[consecutiveCount].weight === tuples[0].weight &&
        tuples[consecutiveCount].reps === tuples[0].reps
      ) {
        consecutiveCount++;
      }

      const dateSpanDays =
        consecutiveCount >= 2
          ? (entries[0].date.getTime() - entries[consecutiveCount - 1].date.getTime()) / MS_PER_DAY
          : 0;

      const isInPlateau = consecutiveCount >= 4 || (consecutiveCount >= 2 && dateSpanDays >= 14);

      results.push({
        exerciseName,
        dayOfWeek,
        isInPlateau,
        consecutiveCount,
        suggestion: isInPlateau ? pickSuggestion(tuples, consecutiveCount) : null,
      });
    }

    return results;
  }
}
