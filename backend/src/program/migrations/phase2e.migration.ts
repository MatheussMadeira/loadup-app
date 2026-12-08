import { Connection, Types } from 'mongoose';
import { deriveMeasureType, isMeasureType } from '../../common/exercise/measure-type';
import { LEGACY_SERIES_TYPES, normalizeSeriesType } from '../../common/series/series-type';
import { workoutLabel } from '../../workouts/workout.schema';

/**
 * Migração da fase 2e (quem roda em produção é o dono, no fim da fase):
 *
 * 1. Tipos de série com o nome novo: warm-up → warmup, adjustment →
 *    adaptation, working → work. Nas sessões (records), nos treinos e na
 *    ficha (dias e versões salvas).
 * 2. measureType e perSide nos exercícios dos treinos e da ficha: deduzidos
 *    das séries (tempo, distância; senão load_reps). Peso do corpo nunca é
 *    deduzido: só o seed ou uma edição marcam.
 * 3. Rótulo curto nos treinos sem rótulo (deduzido do nome).
 *
 * Idempotente (só toca o que falta) e compatível nos dois sentidos: a API já
 * lê os nomes antigos e novos e deduz o que falta. Grava por posição
 * (arrayFilters), sem regravar documentos inteiros: o que o app gravar
 * durante a migração não se perde. dryRun só conta.
 */

export interface Phase2eMigrationReport {
  dryRun: boolean;
  totals: { sessions: number; workouts: number; sheets: number };
  seriesTypes: {
    records: Record<string, number>;
    workoutSeries: Record<string, number>;
    sheetSeries: Record<string, number>;
    snapshotSeries: Record<string, number>;
  };
  measure: { workoutExercises: number; sheetExercises: number; byType: Record<string, number> };
  labels: Array<{ workoutId: string; name: string; label: string }>;
}

const RENAMES = LEGACY_SERIES_TYPES.map((from) => ({ from, to: normalizeSeriesType(from)! }));

interface RawSeries {
  type?: string;
  repsMin?: number;
  reps?: number;
  durationSec?: number;
  distanceM?: number;
  perSide?: boolean;
}
interface RawExercise {
  _id?: string;
  measureType?: string;
  perSide?: boolean;
  series?: RawSeries[];
}

/** Quantos valores `from` existem num caminho de array (por $unwind). */
async function countValues(connection: Connection, collection: string, unwinds: string[], field: string, value: string) {
  const pipeline: object[] = [{ $match: { [`${unwinds.join('.')}.${field}`.replace(/^\./, '')]: value } }];
  let prefix = '';
  for (const path of unwinds) {
    prefix = prefix ? `${prefix}.${path}` : path;
    pipeline.push({ $unwind: `$${prefix}` });
  }
  pipeline.push({ $match: { [`${prefix}.${field}`]: value } }, { $count: 'n' });
  const [row] = await connection.collection(collection).aggregate<{ n: number }>(pipeline).toArray();
  return row?.n ?? 0;
}

export async function migratePhase2e(connection: Connection, { dryRun }: { dryRun: boolean }): Promise<Phase2eMigrationReport> {
  const sessions = connection.collection('trainingsessions');
  const workouts = connection.collection('workouts');
  const sheets = connection.collection('trainingsheets');

  const report: Phase2eMigrationReport = {
    dryRun,
    totals: {
      sessions: await sessions.countDocuments(),
      workouts: await workouts.countDocuments(),
      sheets: await sheets.countDocuments(),
    },
    seriesTypes: { records: {}, workoutSeries: {}, sheetSeries: {}, snapshotSeries: {} },
    measure: { workoutExercises: 0, sheetExercises: 0, byType: {} },
    labels: [],
  };

  // 1. Tipos de série.
  for (const { from, to } of RENAMES) {
    const key = `${from} → ${to}`;
    report.seriesTypes.records[key] = await countValues(connection, 'trainingsessions', ['records'], 'seriesType', from);
    report.seriesTypes.workoutSeries[key] = await countValues(connection, 'workouts', ['exercises', 'series'], 'type', from);
    report.seriesTypes.sheetSeries[key] = await countValues(connection, 'trainingsheets', ['days', 'exercises', 'series'], 'type', from);
    report.seriesTypes.snapshotSeries[key] = await countValues(
      connection,
      'trainingsheets',
      ['snapshots', 'days', 'exercises', 'series'],
      'type',
      from,
    );
    if (dryRun) continue;
    await sessions.updateMany(
      { 'records.seriesType': from },
      { $set: { 'records.$[r].seriesType': to } },
      { arrayFilters: [{ 'r.seriesType': from }] },
    );
    await workouts.updateMany(
      { 'exercises.series.type': from },
      { $set: { 'exercises.$[].series.$[s].type': to } },
      { arrayFilters: [{ 's.type': from }] },
    );
    await sheets.updateMany(
      { 'days.exercises.series.type': from },
      { $set: { 'days.$[].exercises.$[].series.$[s].type': to } },
      { arrayFilters: [{ 's.type': from }] },
    );
    await sheets.updateMany(
      { 'snapshots.days.exercises.series.type': from },
      { $set: { 'snapshots.$[].days.$[].exercises.$[].series.$[s].type': to } },
      { arrayFilters: [{ 's.type': from }] },
    );
  }

  // 2. measureType/perSide nos exercícios (treinos e dias da ficha).
  const fill = (exercise: RawExercise) => {
    const set: Record<string, unknown> = {};
    if (!isMeasureType(exercise.measureType)) set.measureType = deriveMeasureType(exercise.series ?? []);
    if (typeof exercise.perSide !== 'boolean') set.perSide = (exercise.series ?? []).some((s) => s.perSide === true);
    return set;
  };
  const count = (set: Record<string, unknown>) => {
    if (typeof set.measureType === 'string') report.measure.byType[set.measureType] = (report.measure.byType[set.measureType] ?? 0) + 1;
  };

  const workoutCursor = workouts.find(
    { exercises: { $elemMatch: { $or: [{ measureType: { $exists: false } }, { perSide: { $exists: false } }] } } },
    { projection: { exercises: 1 } },
  );
  for await (const doc of workoutCursor) {
    const $set: Record<string, unknown> = {};
    const arrayFilters: object[] = [];
    for (const exercise of (doc.exercises ?? []) as RawExercise[]) {
      const set = fill(exercise);
      if (!Object.keys(set).length || !exercise._id) continue;
      report.measure.workoutExercises += 1;
      count(set);
      const i = arrayFilters.length;
      for (const [k, v] of Object.entries(set)) $set[`exercises.$[e${i}].${k}`] = v;
      arrayFilters.push({ [`e${i}._id`]: exercise._id });
    }
    if (!dryRun && arrayFilters.length) await workouts.updateOne({ _id: doc._id }, { $set }, { arrayFilters });
  }

  const sheetCursor = sheets.find(
    { 'days.exercises': { $elemMatch: { $or: [{ measureType: { $exists: false } }, { perSide: { $exists: false } }] } } },
    { projection: { days: 1 } },
  );
  for await (const doc of sheetCursor) {
    const $set: Record<string, unknown> = {};
    const arrayFilters: object[] = [];
    for (const day of (doc.days ?? []) as Array<{ exercises?: RawExercise[] }>) {
      for (const exercise of day.exercises ?? []) {
        const set = fill(exercise);
        if (!Object.keys(set).length || !exercise._id) continue;
        report.measure.sheetExercises += 1;
        count(set);
        const i = arrayFilters.length;
        for (const [k, v] of Object.entries(set)) $set[`days.$[].exercises.$[e${i}].${k}`] = v;
        arrayFilters.push({ [`e${i}._id`]: exercise._id });
      }
    }
    if (!dryRun && arrayFilters.length) await sheets.updateOne({ _id: doc._id }, { $set }, { arrayFilters });
  }

  // 3. Rótulos.
  const unlabeled = workouts.find(
    { $or: [{ label: { $exists: false } }, { label: null }, { label: '' }] },
    { projection: { name: 1 } },
  );
  for await (const doc of unlabeled) {
    const label = workoutLabel({ name: String(doc.name ?? '') });
    report.labels.push({ workoutId: String(doc._id as Types.ObjectId), name: String(doc.name), label });
    if (!dryRun) await workouts.updateOne({ _id: doc._id, $or: [{ label: { $exists: false } }, { label: null }, { label: '' }] }, { $set: { label } });
  }

  return report;
}

export function formatPhase2eReport(report: Phase2eMigrationReport): string {
  const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
  const lines = [
    report.dryRun ? 'DRY-RUN: nada foi gravado.' : 'Gravado.',
    `No banco: ${report.totals.sessions} sessões, ${report.totals.workouts} treinos, ${report.totals.sheets} fichas`,
    '',
    'Tipos de série com nome antigo:',
  ];
  const groups: Array<[string, Record<string, number>]> = [
    ['séries registradas', report.seriesTypes.records],
    ['séries dos treinos', report.seriesTypes.workoutSeries],
    ['séries da ficha', report.seriesTypes.sheetSeries],
    ['séries das versões salvas da ficha', report.seriesTypes.snapshotSeries],
  ];
  for (const [name, counts] of groups) {
    const detail = Object.entries(counts)
      .filter(([, n]) => n)
      .map(([k, n]) => `${k}: ${n}`)
      .join(', ');
    lines.push(`  ${name}: ${sum(counts)}${detail ? ` (${detail})` : ''}`);
  }
  lines.push(
    '',
    `Tipo de medida/lado preenchidos: ${report.measure.workoutExercises} exercícios de treinos, ${report.measure.sheetExercises} da ficha`,
    `  ${Object.entries(report.measure.byType).map(([k, n]) => `${k}: ${n}`).join(', ') || 'nada a preencher'}`,
    '',
    `Rótulos novos: ${report.labels.length ? report.labels.map((l) => `"${l.name}" → ${l.label}`).join(', ') : 'nenhum'}`,
  );
  return lines.join('\n');
}
