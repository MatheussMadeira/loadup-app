import { Connection, Types } from 'mongoose';
import { normalizeExerciseName } from '../../common/utils/exercise-name.util';
import { CatalogExercise, CatalogExerciseSchema } from '../catalog-exercise.schema';
import { CATALOG_ENTRIES, loadCatalogIndex, seedCatalog } from '../catalog-seed';

/**
 * Migração da fase 2: records e exercícios da ficha passam a referenciar
 * exerciseId, casando pelo nome normalizado (catálogo primeiro, depois os
 * personalizados do dono).
 *
 * - Idempotente: só olha itens sem exerciseId (ausente ou null). Os que não
 *   casam ficam com exerciseId null e o exerciseName intacto; uma nova
 *   execução tenta de novo (por exemplo, depois de criar personalizados).
 * - dryRun: não grava nada, nem o catálogo; só conta e lista.
 * - Grava por posição (arrayFilters pelo _id de cada item), sem regravar a
 *   sessão inteira: séries registradas pelo app durante a migração não se
 *   perdem.
 */

export interface UnmatchedName {
  name: string;
  records: number;
  users: number;
}

export interface ExerciseIdsMigrationReport {
  dryRun: boolean;
  /** O que existe no banco, para conferir o alvo (um banco vazio dá tudo 0). */
  totals: { sessions: number; records: number; sheets: number };
  catalog: { total: number; inserted: number };
  records: { pending: number; matched: number; unmatched: number; withoutId: number };
  sheetExercises: { pending: number; matched: number; unmatched: number };
  unmatchedNames: UnmatchedName[];
  sessionsUpdated: number;
  sheetsUpdated: number;
}

const BATCH = 500;

interface RawRecord {
  _id?: Types.ObjectId;
  exerciseName?: string;
  exerciseId?: Types.ObjectId | null;
}
interface RawSession {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  records?: RawRecord[];
}
interface RawSheetExercise {
  _id?: string;
  name?: string;
  exerciseId?: Types.ObjectId | null;
}
interface RawSheet {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  days?: Array<{ exercises?: RawSheetExercise[] }>;
}

const needsId = (item: { exerciseId?: unknown }) =>
  item.exerciseId === undefined || item.exerciseId === null;

export async function migrateExerciseIds(
  connection: Connection,
  { dryRun }: { dryRun: boolean },
): Promise<ExerciseIdsMigrationReport> {
  const exerciseModel =
    connection.models[CatalogExercise.name] ??
    connection.model(CatalogExercise.name, CatalogExerciseSchema);

  // Catálogo: no dry-run, só em memória (ids fictícios); de verdade, grava e lê os ids.
  let catalog = { total: CATALOG_ENTRIES.length, inserted: 0 };
  let catalogIndex: Map<string, Types.ObjectId>;
  if (dryRun) {
    catalogIndex = await loadCatalogIndex(exerciseModel);
    const missing = CATALOG_ENTRIES.filter((e) => !catalogIndex.has(normalizeExerciseName(e.name)));
    catalog = { total: CATALOG_ENTRIES.length, inserted: missing.length };
    missing.forEach((e) => catalogIndex.set(normalizeExerciseName(e.name), new Types.ObjectId()));
  } else {
    await exerciseModel.createIndexes();
    catalog = await seedCatalog(exerciseModel);
    catalogIndex = await loadCatalogIndex(exerciseModel);
  }

  // Personalizados por dono: userId → (nome normalizado → _id).
  const customDocs = await exerciseModel
    .find({ ownerId: { $ne: null } })
    .select('_id ownerId normalizedName')
    .lean<Array<{ _id: Types.ObjectId; ownerId: Types.ObjectId; normalizedName: string }>>()
    .exec();
  const customs = new Map<string, Map<string, Types.ObjectId>>();
  customDocs.forEach((d) => {
    const key = d.ownerId.toString();
    if (!customs.has(key)) customs.set(key, new Map());
    customs.get(key)!.set(d.normalizedName, d._id);
  });
  const resolve = (userId: Types.ObjectId, name: string | undefined): Types.ObjectId | null => {
    if (!name) return null;
    const normalized = normalizeExerciseName(name);
    return catalogIndex.get(normalized) ?? customs.get(userId.toString())?.get(normalized) ?? null;
  };

  const sessionsTotal = await connection.collection('trainingsessions').countDocuments();
  const [recordsAgg] = await connection
    .collection('trainingsessions')
    .aggregate<{ n: number }>([{ $project: { n: { $size: { $ifNull: ['$records', []] } } } }, { $group: { _id: null, n: { $sum: '$n' } } }])
    .toArray();
  const sheetsTotal = await connection.collection('trainingsheets').countDocuments();

  const report: ExerciseIdsMigrationReport = {
    dryRun,
    totals: { sessions: sessionsTotal, records: recordsAgg?.n ?? 0, sheets: sheetsTotal },
    catalog,
    records: { pending: 0, matched: 0, unmatched: 0, withoutId: 0 },
    sheetExercises: { pending: 0, matched: 0, unmatched: 0 },
    unmatchedNames: [],
    sessionsUpdated: 0,
    sheetsUpdated: 0,
  };
  const unmatched = new Map<string, { name: string; records: number; users: Set<string> }>();

  // ---- records das sessões
  const sessions = connection.collection<RawSession>('trainingsessions');
  const cursor = sessions.find(
    { records: { $elemMatch: { $or: [{ exerciseId: { $exists: false } }, { exerciseId: null }] } } },
    { projection: { userId: 1, 'records._id': 1, 'records.exerciseName': 1, 'records.exerciseId': 1 } },
  );
  let ops: Parameters<typeof sessions.bulkWrite>[0] = [];
  const flushSessions = async () => {
    if (!ops.length) return;
    if (!dryRun) await sessions.bulkWrite(ops, { ordered: false });
    report.sessionsUpdated += ops.length;
    ops = [];
  };
  for await (const session of cursor) {
    const $set: Record<string, Types.ObjectId | null> = {};
    const arrayFilters: Record<string, unknown>[] = [];
    (session.records ?? []).filter(needsId).forEach((record) => {
      report.records.pending += 1;
      if (!record._id) {
        report.records.withoutId += 1;
        return;
      }
      const id = resolve(session.userId, record.exerciseName);
      if (id) {
        report.records.matched += 1;
      } else {
        report.records.unmatched += 1;
        const key = normalizeExerciseName(record.exerciseName ?? '(sem nome)');
        const entry = unmatched.get(key) ?? {
          name: record.exerciseName ?? '(sem nome)',
          records: 0,
          users: new Set<string>(),
        };
        entry.records += 1;
        entry.users.add(session.userId.toString());
        unmatched.set(key, entry);
      }
      const i = arrayFilters.length;
      $set[`records.$[r${i}].exerciseId`] = id;
      arrayFilters.push({ [`r${i}._id`]: record._id });
    });
    if (arrayFilters.length) {
      ops.push({ updateOne: { filter: { _id: session._id }, update: { $set }, arrayFilters } });
      if (ops.length >= BATCH) await flushSessions();
    }
  }
  await flushSessions();

  // ---- exercícios da ficha semanal
  const sheets = connection.collection<RawSheet>('trainingsheets');
  let sheetOps: Parameters<typeof sheets.bulkWrite>[0] = [];
  for await (const sheet of sheets.find(
    {},
    { projection: { userId: 1, 'days.exercises._id': 1, 'days.exercises.name': 1, 'days.exercises.exerciseId': 1 } },
  )) {
    const $set: Record<string, Types.ObjectId | null> = {};
    const arrayFilters: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    (sheet.days ?? []).forEach((day) =>
      (day.exercises ?? []).filter(needsId).forEach((ex) => {
        report.sheetExercises.pending += 1;
        const id = resolve(sheet.userId, ex.name);
        if (id) report.sheetExercises.matched += 1;
        else report.sheetExercises.unmatched += 1;
        if (!ex._id || seen.has(ex._id)) return;
        seen.add(ex._id);
        const i = arrayFilters.length;
        $set[`days.$[].exercises.$[e${i}].exerciseId`] = id;
        arrayFilters.push({ [`e${i}._id`]: ex._id });
      }),
    );
    if (arrayFilters.length) {
      sheetOps.push({ updateOne: { filter: { _id: sheet._id }, update: { $set }, arrayFilters } });
    }
    if (sheetOps.length >= BATCH) {
      if (!dryRun) await sheets.bulkWrite(sheetOps, { ordered: false });
      report.sheetsUpdated += sheetOps.length;
      sheetOps = [];
    }
  }
  if (sheetOps.length) {
    if (!dryRun) await sheets.bulkWrite(sheetOps, { ordered: false });
    report.sheetsUpdated += sheetOps.length;
  }

  report.unmatchedNames = [...unmatched.values()]
    .map((u) => ({ name: u.name, records: u.records, users: u.users.size }))
    .sort((a, b) => b.records - a.records || a.name.localeCompare(b.name));
  return report;
}

/** Relatório legível para o terminal. */
export function formatMigrationReport(r: ExerciseIdsMigrationReport): string {
  const lines = [
    r.dryRun ? '== DRY-RUN: nada foi gravado ==' : '== Migração aplicada ==',
    `No banco: ${r.totals.sessions} sessões, ${r.totals.records} records, ${r.totals.sheets} fichas`,
    `Catálogo: ${r.catalog.total} exercícios, ${r.catalog.inserted} ${r.dryRun ? 'seriam criados' : 'criados'}`,
    `Records sem exerciseId: ${r.records.pending}`,
    `  casaram por nome: ${r.records.matched}`,
    `  sem match (ficam com exerciseName e exerciseId null): ${r.records.unmatched}`,
  ];
  if (r.records.withoutId) lines.push(`  sem _id (ignorados): ${r.records.withoutId}`);
  lines.push(
    `Exercícios da ficha sem exerciseId: ${r.sheetExercises.pending} (casaram ${r.sheetExercises.matched}, sem match ${r.sheetExercises.unmatched})`,
    `Sessões ${r.dryRun ? 'a atualizar' : 'atualizadas'}: ${r.sessionsUpdated}; fichas: ${r.sheetsUpdated}`,
  );
  if (r.unmatchedNames.length) {
    lines.push('', 'Nomes sem match (records · usuários):');
    r.unmatchedNames.forEach((u) => lines.push(`  ${u.name} · ${u.records} · ${u.users}`));
  }
  return lines.join('\n');
}
