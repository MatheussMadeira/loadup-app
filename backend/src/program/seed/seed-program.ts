import { Connection, Types } from 'mongoose';
import { saoPauloDayKey } from '../../common/utils/timezone.util';
import { ExerciseCatalogService } from '../../exercise-catalog/exercise-catalog.service';
import { WorkoutsService } from '../../workouts/workouts.service';
import { ProgramService } from '../program.service';
import { BRIEF_PROGRAM, BRIEF_WORKOUTS, BriefWorkout } from './brief-plan';

export interface SeedDeps {
  connection: Connection;
  workouts: WorkoutsService;
  catalog: ExerciseCatalogService;
  programs: ProgramService;
}

export interface SeedOptions {
  email: string;
  dryRun: boolean;
  /** Início da semana 1 (YYYY-MM-DD). Padrão: o do programa que já existe, senão hoje (SP). */
  startDate?: string;
  now?: Date;
}

export type ExerciseMatch = 'catálogo' | 'personalizado existente' | 'novo personalizado';

export interface SeedReport {
  dryRun: boolean;
  userId: string;
  workouts: Array<{
    name: string;
    label: string;
    action: 'criar' | 'substituir exercícios';
    exercises: Array<{ name: string; match: ExerciseMatch; sets: number; circuit?: string; measure?: string; perSide?: boolean }>;
  }>;
  program: {
    action: 'criar' | 'substituir';
    name: string;
    startDate: string;
    rotation: string[];
    optional: string[];
    restRules: string[];
    active: true;
  };
}

export class SeedError extends Error {}

/**
 * Seed do plano do brief (treinos A, B, C e D e o programa) na conta de um
 * usuário, pelo email. Idempotente: rodar de novo substitui os exercícios dos
 * treinos com esses nomes e o programa, sem duplicar nada. Em dry-run só lê.
 */
export async function seedBriefProgram(deps: SeedDeps, options: SeedOptions): Promise<SeedReport> {
  const email = options.email.trim().toLowerCase();
  const user = await deps.connection
    .collection('users')
    .findOne<{ _id: Types.ObjectId }>({ email }, { projection: { _id: 1 } });
  if (!user) throw new SeedError(`Nenhum usuário com o email ${email}`);
  const userId = String(user._id);

  if (options.startDate !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(options.startDate)) {
    throw new SeedError('--start deve ser YYYY-MM-DD');
  }
  const existingProgram = await deps.programs.getProgram(userId);
  const startDate =
    options.startDate ??
    (existingProgram ? saoPauloDayKey(existingProgram.startDate) : saoPauloDayKey(options.now ?? new Date()));

  const report: SeedReport = {
    dryRun: options.dryRun,
    userId,
    workouts: [],
    program: {
      action: existingProgram ? 'substituir' : 'criar',
      name: BRIEF_PROGRAM.name,
      startDate,
      rotation: BRIEF_PROGRAM.rotation,
      optional: BRIEF_PROGRAM.optional,
      restRules: BRIEF_PROGRAM.restRules.map((r) => `${r.minHours} h entre ${r.workouts.join(' e ')}`),
      active: true,
    },
  };

  const idsByLabel = new Map<string, string>();
  for (const plan of BRIEF_WORKOUTS) {
    // Pelo nome novo ou pelo antigo ("A"): rodar de novo substitui, não duplica.
    const existing =
      (await deps.workouts.findByName(userId, plan.name)) ?? (await deps.workouts.findByName(userId, plan.legacyName));
    report.workouts.push({
      name: plan.name,
      label: plan.label,
      action: existing ? 'substituir exercícios' : 'criar',
      exercises: await describeExercises(deps, userId, plan),
    });
    if (options.dryRun) continue;
    const saved = existing
      ? await deps.workouts.updateWorkout(userId, String(existing._id), {
          name: plan.name,
          label: plan.label,
          notes: plan.notes,
          exercises: plan.exercises,
        })
      : await deps.workouts.createWorkout(userId, plan);
    idsByLabel.set(plan.label, String(saved._id));
  }

  if (!options.dryRun) {
    const id = (label: string) => {
      const found = idsByLabel.get(label);
      if (!found) throw new SeedError(`Treino ${label} não foi criado`);
      return found;
    };
    await deps.programs.upsertProgram(userId, {
      name: BRIEF_PROGRAM.name,
      startDate,
      rotation: BRIEF_PROGRAM.rotation.map(id),
      optional: BRIEF_PROGRAM.optional.map(id),
      restRules: BRIEF_PROGRAM.restRules.map((r) => ({ workoutIds: r.workouts.map(id), minHours: r.minHours })),
      weeklySessionTarget: BRIEF_PROGRAM.weeklySessionTarget,
      active: true,
    });
  }
  return report;
}

/** Como cada exercício será resolvido, sem gravar nada (serve ao dry-run e ao relatório). */
async function describeExercises(deps: SeedDeps, userId: string, plan: BriefWorkout) {
  const out: SeedReport['workouts'][number]['exercises'] = [];
  for (const exercise of plan.exercises) {
    const name = exercise.exercise!;
    const found = await deps.catalog.findByName(userId, name);
    out.push({
      name,
      ...(exercise.measureType && { measure: exercise.measureType }),
      ...(exercise.perSide && { perSide: true }),
      match: !found ? 'novo personalizado' : found.custom ? 'personalizado existente' : 'catálogo',
      sets: exercise.rounds ?? exercise.sets.length,
      ...(exercise.groupId && { circuit: exercise.groupId }),
    });
  }
  return out;
}

export function formatSeedReport(report: SeedReport): string {
  const lines = [
    report.dryRun ? 'DRY-RUN: nada foi gravado.' : 'Gravado.',
    `Usuário: ${report.userId}`,
    '',
  ];
  for (const w of report.workouts) {
    lines.push(`Treino ${w.label} · ${w.name}: ${w.action}`);
    for (const e of w.exercises) {
      const unit = e.circuit ? `${e.sets} voltas, circuito ${e.circuit}` : `${e.sets} séries`;
      const measure = [e.measure, e.perSide && 'por lado'].filter(Boolean).join(', ');
      lines.push(`  - ${e.name} (${unit}${measure ? `; ${measure}` : ''}) → ${e.match}`);
    }
  }
  const p = report.program;
  lines.push(
    '',
    `Programa "${p.name}": ${p.action}`,
    `  início do ciclo: ${p.startDate} (4 semanas, a 4ª de deload)`,
    `  fila: ${p.rotation.join(' → ')} · opcional: ${p.optional.join(', ')} · meta: ${BRIEF_PROGRAM.weeklySessionTarget} treinos/semana`,
    `  regras: ${p.restRules.join('; ')}`,
    '  modo programa: ativo',
  );
  const created = report.workouts.flatMap((w) => w.exercises).filter((e) => e.match === 'novo personalizado');
  if (created.length) {
    lines.push('', `Exercícios personalizados novos: ${[...new Set(created.map((e) => e.name))].join(', ')}`);
  }
  return lines.join('\n');
}
