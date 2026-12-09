import { Connection, Types } from 'mongoose';
import { measureTypeOf, MeasureType } from '../common/exercise/measure-type';
import { isWorkSet } from '../common/series/series-type';
import { normalizeExerciseName } from '../common/utils/exercise-name.util';

/**
 * Relatório SOMENTE LEITURA: séries de trabalho gravadas com 0,5 kg em
 * exercícios de carga × reps. Até a correção do front, a carga começava em
 * 0,5 kg quando não havia carga anterior, e a série era salva assim sem
 * aviso. O dono decide o que apagar; este módulo não escreve nada.
 *
 * O tipo de medida vem do exercício do treino (modo programa) ou da ficha
 * (pelo nome normalizado); sem nenhum dos dois, carga × reps (o padrão).
 */

export const SUSPECT_WEIGHT = 0.5;

export interface HalfKgRow {
  email: string;
  date: string; // AAAA-MM-DD
  sessionId: string;
  recordId: string;
  clientId: string | null;
  workout: string; // nome do treino ou "Ficha (dia)"
  exerciseName: string;
  seriesType: string;
  seriesOrder: number;
  reps: number | null;
  measureType: MeasureType;
  measureSource: 'treino' | 'ficha' | 'padrão';
  /** Outras séries de trabalho do mesmo exercício na mesma sessão com carga > 0,5 kg. */
  otherLoadsSameSession: number[];
}

export interface HalfKgReport {
  totals: { sessionsScanned: number; rows: number; users: number; exercises: number };
  rows: HalfKgRow[];
}

interface RawRecord {
  _id: Types.ObjectId;
  clientId?: string;
  exerciseName: string;
  seriesType: string;
  seriesOrder: number;
  weight?: number;
  repsCompleted?: number;
}
interface RawSession {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  date: Date;
  dayOfWeek?: string;
  workoutId?: Types.ObjectId | null;
  workoutName?: string;
  records: RawRecord[];
}
interface RawExercise {
  name?: string;
  measureType?: string | null;
  series?: object[];
}

export async function reportHalfKgSets(
  connection: Connection,
  opts: { email?: string } = {},
): Promise<HalfKgReport> {
  const users = connection.collection('users');
  const sessions = connection.collection<RawSession>('trainingsessions');

  let userFilter: object = {};
  if (opts.email) {
    const user = await users.findOne(
      { email: opts.email.toLowerCase().trim() },
      { projection: { _id: 1 } },
    );
    if (!user) return { totals: { sessionsScanned: 0, rows: 0, users: 0, exercises: 0 }, rows: [] };
    userFilter = { userId: user._id };
  }

  const found = await sessions
    .find(
      { ...userFilter, 'records.weight': SUSPECT_WEIGHT },
      {
        projection: { userId: 1, date: 1, dayOfWeek: 1, workoutId: 1, workoutName: 1, records: 1 },
      },
    )
    .sort({ date: 1 })
    .toArray();

  const emailCache = new Map<string, string>();
  const workoutCache = new Map<string, Map<string, RawExercise>>();
  const sheetCache = new Map<string, Map<string, RawExercise>>();

  const emailOf = async (userId: Types.ObjectId) => {
    const key = String(userId);
    if (!emailCache.has(key)) {
      const u = await users.findOne({ _id: userId }, { projection: { email: 1 } });
      emailCache.set(key, (u?.email as string | undefined) ?? `(usuário ${key})`);
    }
    return emailCache.get(key)!;
  };
  const byName = (exercises: RawExercise[] = []) =>
    new Map(
      exercises.filter((e) => e.name).map((e) => [normalizeExerciseName(e.name!), e] as const),
    );
  const workoutExercises = async (workoutId: Types.ObjectId) => {
    const key = String(workoutId);
    if (!workoutCache.has(key)) {
      const w = await connection
        .collection('workouts')
        .findOne({ _id: workoutId }, { projection: { exercises: 1 } });
      workoutCache.set(key, byName(w?.exercises as RawExercise[] | undefined));
    }
    return workoutCache.get(key)!;
  };
  const sheetExercises = async (userId: Types.ObjectId) => {
    const key = String(userId);
    if (!sheetCache.has(key)) {
      const s = await connection
        .collection('trainingsheets')
        .findOne({ userId }, { projection: { days: 1 } });
      const all = ((s?.days as Array<{ exercises?: RawExercise[] }> | undefined) ?? []).flatMap(
        (d) => d.exercises ?? [],
      );
      sheetCache.set(key, byName(all));
    }
    return sheetCache.get(key)!;
  };

  const rows: HalfKgRow[] = [];
  for (const session of found) {
    const fromWorkout = session.workoutId ? await workoutExercises(session.workoutId) : null;
    for (const record of session.records ?? []) {
      if (record.weight !== SUSPECT_WEIGHT || !isWorkSet(record.seriesType)) continue;
      if (typeof record.repsCompleted !== 'number') continue; // tempo/distância: carga opcional
      const nameKey = normalizeExerciseName(record.exerciseName);
      let exercise = fromWorkout?.get(nameKey);
      let source: HalfKgRow['measureSource'] = exercise ? 'treino' : 'padrão';
      if (!exercise && !session.workoutId) {
        exercise = (await sheetExercises(session.userId)).get(nameKey);
        if (exercise) source = 'ficha';
      }
      const measureType: MeasureType = exercise ? measureTypeOf(exercise) : 'load_reps';
      if (measureType !== 'load_reps') continue;

      const otherLoads = session.records
        .filter(
          (r) =>
            r !== record &&
            normalizeExerciseName(r.exerciseName) === nameKey &&
            isWorkSet(r.seriesType) &&
            typeof r.weight === 'number' &&
            r.weight > SUSPECT_WEIGHT,
        )
        .map((r) => r.weight!);

      rows.push({
        email: await emailOf(session.userId),
        date: session.date.toISOString().slice(0, 10),
        sessionId: String(session._id),
        recordId: String(record._id),
        clientId: record.clientId ?? null,
        workout:
          session.workoutName ??
          (session.workoutId ? '(treino)' : `Ficha (${session.dayOfWeek ?? '?'})`),
        exerciseName: record.exerciseName,
        seriesType: record.seriesType,
        seriesOrder: record.seriesOrder,
        reps: record.repsCompleted ?? null,
        measureType,
        measureSource: source,
        otherLoadsSameSession: otherLoads,
      });
    }
  }

  return {
    totals: {
      sessionsScanned: found.length,
      rows: rows.length,
      users: new Set(rows.map((r) => r.email)).size,
      exercises: new Set(rows.map((r) => normalizeExerciseName(r.exerciseName))).size,
    },
    rows,
  };
}

const csvCell = (v: unknown) => {
  const s = Array.isArray(v) ? v.join(' ') : v == null ? '' : String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV (separador ;, abre direto no Excel/Sheets em pt-BR). */
export function formatHalfKgCsv(report: HalfKgReport): string {
  const header = [
    'email',
    'data',
    'treino',
    'exercicio',
    'tipo_serie',
    'ordem',
    'reps',
    'outras_cargas_na_sessao',
    'medida',
    'origem_medida',
    'sessionId',
    'recordId',
    'clientId',
  ];
  const lines = report.rows.map((r) =>
    [
      r.email,
      r.date,
      r.workout,
      r.exerciseName,
      r.seriesType,
      r.seriesOrder,
      r.reps,
      r.otherLoadsSameSession,
      r.measureType,
      r.measureSource,
      r.sessionId,
      r.recordId,
      r.clientId,
    ]
      .map(csvCell)
      .join(';'),
  );
  return [header.join(';'), ...lines].join('\n');
}

/** Resumo legível: totais e contagem por exercício. */
export function formatHalfKgSummary(report: HalfKgReport): string {
  const perExercise = new Map<string, number>();
  for (const r of report.rows)
    perExercise.set(r.exerciseName, (perExercise.get(r.exerciseName) ?? 0) + 1);
  const lines = [
    `Sessões com alguma série de 0,5 kg: ${report.totals.sessionsScanned}`,
    `Séries de trabalho com 0,5 kg em carga × reps: ${report.totals.rows} (${report.totals.users} usuário(s), ${report.totals.exercises} exercício(s))`,
  ];
  const sorted = Array.from(perExercise.entries()).sort((a, b) => b[1] - a[1]);
  for (const [name, n] of sorted) lines.push(`  ${n}× ${name}`);
  lines.push('Nada foi alterado.');
  return lines.join('\n');
}
