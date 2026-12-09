import { Connection, Types } from 'mongoose';
import {
  getSaoPauloStartOfDayUtc,
  parseSaoPauloDay,
  saoPauloDayKey,
} from '../common/utils/timezone.util';
import { LEVEL_LABEL, PunchupLevel } from './content';
import { gymDayXp } from './punchup.logic';
import { PUNCHUP_LEVELS } from './punchup.schemas';

/**
 * Migração + seed do PunchUp (fase P1) para UM usuário:
 *
 * - migração: os dias de boxe antigos ("fiz boxe hoje", sem origem) ganham a
 *   origem "gym". Não muda o significado (sem origem já conta como academia);
 *   deixa os dados no formato novo;
 * - seed: cria (ou ajusta) o progresso do PunchUp com o nível inicial e a data
 *   a partir da qual o boxe na academia conta XP e conquistas.
 *
 * Idempotente. dryRun só conta e mostra.
 */

export interface PunchupSetupOptions {
  email: string;
  dryRun: boolean;
  level?: PunchupLevel;
  /** YYYY-MM-DD (SP). Padrão: hoje. Dias de boxe antes dessa data não contam XP. */
  since?: string;
  now?: Date;
}

export interface PunchupSetupReport {
  dryRun: boolean;
  found: boolean;
  activitiesBackfilled: number;
  profile: 'created' | 'updated' | 'unchanged';
  level: PunchupLevel;
  startedAt: string;
  gymDaysSince: number;
  gymXpSince: number;
}

export async function setupPunchup(
  connection: Connection,
  options: PunchupSetupOptions,
): Promise<PunchupSetupReport> {
  const now = options.now ?? new Date();
  if (options.level && !(PUNCHUP_LEVELS as readonly string[]).includes(options.level)) {
    throw new Error(`--level deve ser ${PUNCHUP_LEVELS.join(', ')}`);
  }
  const since = options.since
    ? parseSaoPauloDay(options.since, 'since')
    : getSaoPauloStartOfDayUtc(now);
  if (since > now) throw new Error('--since não pode ser no futuro');

  const user = await connection
    .collection('users')
    .findOne({ email: options.email.trim().toLowerCase() }, { projection: { _id: 1 } });
  const empty: PunchupSetupReport = {
    dryRun: options.dryRun,
    found: false,
    activitiesBackfilled: 0,
    profile: 'unchanged',
    level: options.level ?? 'beginner',
    startedAt: saoPauloDayKey(since),
    gymDaysSince: 0,
    gymXpSince: 0,
  };
  if (!user) return empty;
  const userId = user._id as Types.ObjectId;

  const activities = connection.collection('activities');
  const legacy = {
    userId,
    type: 'boxing',
    $or: [{ sources: { $exists: false } }, { sources: { $size: 0 } }],
  };
  const activitiesBackfilled = await activities.countDocuments(legacy);
  if (!options.dryRun && activitiesBackfilled) {
    await activities.updateMany(legacy, { $set: { sources: ['gym'] } });
  }

  const progress = connection.collection('punchup_progress');
  const current = await progress.findOne({ userId });
  let profile: PunchupSetupReport['profile'] = 'unchanged';
  let level: PunchupLevel =
    (current?.level as PunchupLevel | undefined) ?? options.level ?? 'beginner';
  const startedAt: Date = options.since || !current ? since : (current.startedAt as Date);
  if (!current) {
    profile = 'created';
    level = options.level ?? 'beginner';
    if (!options.dryRun) {
      await progress.insertOne({
        userId,
        level,
        levelStartedAt: now,
        startedAt,
        testsPassed: [],
        achievements: [],
        settings: {
          voice: true,
          voiceEverySec: 7,
          bellVolume: 0.8,
          stance: 'orthodox',
          equipment: ['rope'],
          weeklyBoxingTarget: 3,
          onboardingDone: false,
          heavyLegWorkoutIds: [],
        },
        videos: {},
        extraPunches: [],
        createdAt: now,
        updatedAt: now,
      });
    }
  } else {
    const set: Record<string, unknown> = {};
    if (options.level && options.level !== current.level) {
      set.level = options.level;
      set.levelStartedAt = now;
      level = options.level;
    }
    if (options.since && (current.startedAt as Date).getTime() !== since.getTime())
      set.startedAt = since;
    if (Object.keys(set).length) {
      profile = 'updated';
      if (!options.dryRun)
        await progress.updateOne({ _id: current._id }, { $set: { ...set, updatedAt: now } });
    }
  }

  const days = await activities
    .find(
      { userId, type: 'boxing', date: { $gte: startedAt } },
      { projection: { date: 1, sources: 1, gym: 1 } },
    )
    .toArray();
  const gymDays = days.filter((d) => gymDayXp(d as never) > 0);
  return {
    dryRun: options.dryRun,
    found: true,
    activitiesBackfilled,
    profile,
    level,
    startedAt: saoPauloDayKey(startedAt),
    gymDaysSince: gymDays.length,
    gymXpSince: gymDays.reduce((n, d) => n + gymDayXp(d as never), 0),
  };
}

export function formatPunchupSetup(r: PunchupSetupReport): string {
  if (!r.found) return 'Usuário não encontrado: nada feito.';
  const verb = r.dryRun ? 'faria' : 'fez';
  return [
    `PunchUp${r.dryRun ? ' (dry-run, nada gravado)' : ''}:`,
    `- migração: ${r.activitiesBackfilled} dia(s) de boxe antigos ${r.dryRun ? 'ganhariam' : 'ganharam'} a origem "academia"`,
    `- progresso: ${r.profile === 'created' ? `${verb} a criação` : r.profile === 'updated' ? `${verb} o ajuste` : 'sem mudança'} · nível ${LEVEL_LABEL[r.level]} · conta a partir de ${r.startedAt}`,
    `- boxe na academia desde ${r.startedAt}: ${r.gymDaysSince} dia(s), ${r.gymXpSince} XP`,
  ].join('\n');
}
