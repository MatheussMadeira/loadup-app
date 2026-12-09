import { Connection, Types } from 'mongoose';
import { measureTypeOf } from '../common/exercise/measure-type';
import { isWorkSet } from '../common/series/series-type';
import { normalizeExerciseName } from '../common/utils/exercise-name.util';
import { SUSPECT_WEIGHT } from './half-kg-sets.report';

/**
 * Correção das séries de 0,5 kg de UM usuário (decisão do dono, depois do
 * relatório report:half-kg):
 *
 * - exercícios de peso do corpo: a série fica com carga 0;
 * - exercícios por tempo: as "reps" viram segundos (durationSec) e a carga sai;
 * - os demais exercícios de carga × reps: a série de 0,5 kg é apagada
 *   (carga esquecida), mais as exclusões extras listadas no plano;
 * - na ficha do usuário, os exercícios ganham o tipo (peso do corpo/tempo);
 *   nos por tempo, as séries passam de reps para segundos.
 *
 * Idempotente (uma segunda execução não acha nada). Grava por posição
 * (arrayFilters / $pull por _id), sem regravar documentos inteiros.
 * dryRun só conta e lista.
 */

export interface HalfKgFixPlan {
  email: string;
  dryRun: boolean;
  bodyweight: string[];
  time: string[];
  /** Séries extras para apagar (ex.: outra carga suspeita no mesmo dia). */
  extraDeletes: Array<{ date: string; exerciseName: string; weight: number }>;
}

export interface HalfKgFixAction {
  action: 'zerar carga' | 'virar tempo' | 'apagar';
  date: string;
  exerciseName: string;
  seriesOrder: number;
  weight: number | null;
  reps: number | null;
  sessionId: string;
  recordId: string;
}

export interface HalfKgFixReport {
  dryRun: boolean;
  found: boolean;
  actions: HalfKgFixAction[];
  sheet: Array<{ day: string; exerciseName: string; measureType: string; seriesConverted: number }>;
}

interface RawRecord {
  _id: Types.ObjectId;
  exerciseName: string;
  seriesType: string;
  seriesOrder: number;
  weight?: number;
  repsCompleted?: number;
}
interface RawSeries {
  repsMin?: number;
  repsMax?: number;
  reps?: number;
  durationSec?: number;
}
interface RawExercise {
  _id: string;
  name: string;
  measureType?: string;
  series?: RawSeries[];
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export async function fixHalfKg(
  connection: Connection,
  plan: HalfKgFixPlan,
): Promise<HalfKgFixReport> {
  const report: HalfKgFixReport = { dryRun: plan.dryRun, found: false, actions: [], sheet: [] };
  const user = await connection
    .collection('users')
    .findOne({ email: plan.email.toLowerCase().trim() }, { projection: { _id: 1 } });
  if (!user) return report;
  report.found = true;
  const userId = user._id as Types.ObjectId;

  const bodyweight = new Set(plan.bodyweight.map(normalizeExerciseName));
  const time = new Set(plan.time.map(normalizeExerciseName));
  const extra = plan.extraDeletes.map((e) => ({
    ...e,
    key: normalizeExerciseName(e.exerciseName),
  }));

  const sheets = connection.collection('trainingsheets');
  const sheet = await sheets.findOne({ userId }, { projection: { days: 1 } });
  const days =
    (sheet?.days as Array<{ dayOfWeek?: string; exercises?: RawExercise[] }> | undefined) ?? [];
  const sheetByName = new Map<string, RawExercise>();
  for (const d of days)
    for (const e of d.exercises ?? []) sheetByName.set(normalizeExerciseName(e.name), e);

  const workoutCache = new Map<string, Map<string, RawExercise>>();
  const workoutExercises = async (id: Types.ObjectId) => {
    const key = String(id);
    if (!workoutCache.has(key)) {
      const w = await connection
        .collection('workouts')
        .findOne({ _id: id }, { projection: { exercises: 1 } });
      const list = (w?.exercises as RawExercise[] | undefined) ?? [];
      workoutCache.set(key, new Map(list.map((e) => [normalizeExerciseName(e.name), e])));
    }
    return workoutCache.get(key)!;
  };

  // 1. Séries das sessões.
  const sessions = connection.collection('trainingsessions');
  const extraWeights = extra.map((e) => e.weight);
  const found = await sessions
    .find(
      { userId, 'records.weight': { $in: [SUSPECT_WEIGHT, ...extraWeights] } },
      { projection: { date: 1, workoutId: 1, records: 1 } },
    )
    .sort({ date: 1 })
    .toArray();

  for (const session of found) {
    const date = dayKey(session.date as Date);
    const fromWorkout = session.workoutId
      ? await workoutExercises(session.workoutId as Types.ObjectId)
      : null;
    const zero: Types.ObjectId[] = [];
    const toTime: Array<{ id: Types.ObjectId; seconds: number }> = [];
    const remove: Types.ObjectId[] = [];

    for (const r of (session.records as RawRecord[]) ?? []) {
      if (!isWorkSet(r.seriesType) || typeof r.repsCompleted !== 'number') continue;
      const key = normalizeExerciseName(r.exerciseName);
      const base = {
        date,
        exerciseName: r.exerciseName,
        seriesOrder: r.seriesOrder,
        weight: r.weight ?? null,
        reps: r.repsCompleted,
        sessionId: String(session._id),
        recordId: String(r._id),
      };
      const isExtra = extra.some((e) => e.date === date && e.key === key && e.weight === r.weight);
      if (isExtra) {
        remove.push(r._id);
        report.actions.push({ action: 'apagar', ...base });
        continue;
      }
      if (r.weight !== SUSPECT_WEIGHT) continue;
      if (bodyweight.has(key)) {
        zero.push(r._id);
        report.actions.push({ action: 'zerar carga', ...base });
      } else if (time.has(key)) {
        toTime.push({ id: r._id, seconds: Math.min(3600, Math.max(1, r.repsCompleted)) });
        report.actions.push({ action: 'virar tempo', ...base });
      } else {
        const planned =
          fromWorkout?.get(key) ?? (session.workoutId ? undefined : sheetByName.get(key));
        if (planned && measureTypeOf(planned) !== 'load_reps') continue;
        remove.push(r._id);
        report.actions.push({ action: 'apagar', ...base });
      }
    }

    if (plan.dryRun) continue;
    if (zero.length) {
      await sessions.updateOne(
        { _id: session._id },
        { $set: { 'records.$[r].weight': 0 } },
        { arrayFilters: [{ 'r._id': { $in: zero } }] },
      );
    }
    for (const t of toTime) {
      await sessions.updateOne(
        { _id: session._id },
        {
          $set: { 'records.$[r].durationSec': t.seconds },
          $unset: {
            'records.$[r].repsCompleted': '',
            'records.$[r].weight': '',
            'records.$[r].rirActual': '',
          },
        },
        { arrayFilters: [{ 'r._id': t.id }] },
      );
    }
    if (remove.length) {
      await sessions.updateOne({ _id: session._id }, {
        $pull: { records: { _id: { $in: remove } } },
      } as object);
    }
  }

  // 2. Tipo dos exercícios na ficha.
  for (const d of days) {
    for (const e of d.exercises ?? []) {
      const key = normalizeExerciseName(e.name);
      const target = bodyweight.has(key) ? 'bodyweight_reps' : time.has(key) ? 'time' : null;
      if (!target) continue;
      const series = e.series ?? [];
      const needsSeries = target === 'time' && series.some((s) => s.durationSec === undefined);
      if (e.measureType === target && !needsSeries) continue;
      report.sheet.push({
        day: d.dayOfWeek ?? '?',
        exerciseName: e.name,
        measureType: target,
        seriesConverted: needsSeries ? series.length : 0,
      });
      if (plan.dryRun) continue;
      const set: Record<string, unknown> = { 'days.$[d].exercises.$[e].measureType': target };
      const unset: Record<string, ''> = {};
      if (needsSeries) {
        series.forEach((s, i) => {
          const seconds = Math.min(
            3600,
            Math.max(1, s.durationSec ?? s.repsMax ?? s.repsMin ?? s.reps ?? 30),
          );
          set[`days.$[d].exercises.$[e].series.${i}.durationSec`] = seconds;
          unset[`days.$[d].exercises.$[e].series.${i}.repsMin`] = '';
          unset[`days.$[d].exercises.$[e].series.${i}.repsMax`] = '';
          unset[`days.$[d].exercises.$[e].series.${i}.reps`] = '';
          unset[`days.$[d].exercises.$[e].series.${i}.suggestedWeight`] = '';
        });
      }
      await sheets.updateOne(
        { userId },
        { $set: set, ...(Object.keys(unset).length && { $unset: unset }) },
        { arrayFilters: [{ 'd.dayOfWeek': d.dayOfWeek }, { 'e._id': e._id }] },
      );
    }
  }

  return report;
}

export function formatHalfKgFix(report: HalfKgFixReport): string {
  if (!report.found) return 'Usuário não encontrado. Nada foi alterado.';
  const count = (a: HalfKgFixAction['action']) =>
    report.actions.filter((x) => x.action === a).length;
  const lines = [
    report.dryRun ? 'DRY-RUN: nada foi gravado. Isto é o que seria feito:' : 'Aplicado:',
    `  Séries com carga zerada (peso do corpo): ${count('zerar carga')}`,
    `  Séries convertidas para tempo: ${count('virar tempo')}`,
    `  Séries apagadas: ${count('apagar')}`,
  ];
  for (const a of report.actions.filter((x) => x.action === 'apagar')) {
    lines.push(
      `    - ${a.date} ${a.exerciseName} (série ${a.seriesOrder}, ${a.weight} kg × ${a.reps})`,
    );
  }
  lines.push(`  Exercícios da ficha com tipo novo: ${report.sheet.length}`);
  for (const s of report.sheet) {
    lines.push(
      `    - ${s.day}: ${s.exerciseName} → ${s.measureType}${s.seriesConverted ? ` (${s.seriesConverted} série(s) em segundos)` : ''}`,
    );
  }
  return lines.join('\n');
}
