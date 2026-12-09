import { isWorkSet, normalizeSeriesType } from '../common/series/series-type';
import { TRAINING_METHODOLOGY } from '../mcp/methodology';

/**
 * Contexto enxuto do Coach (fase 4): prompt de sistema com a metodologia, o
 * plano resumido, o resumo dos últimos 14 dias e o treino de hoje. Funções
 * puras: recebem os dados já lidos e devolvem texto curto (cota de tokens do
 * Groq é pequena).
 */

export interface SeriesLike {
  type?: string | null;
  reps?: number | null;
  repsMin?: number | null;
  repsMax?: number | null;
  durationSec?: number | null;
  distanceM?: number | null;
  perSide?: boolean | null;
  suggestedWeight?: number | null;
  rirTarget?: number | null;
}

export interface ExerciseLike {
  _id?: unknown;
  name: string;
  series?: SeriesLike[];
  perSide?: boolean | null;
  groupId?: string | null;
  rounds?: number | null;
}

/** "3×8–10", "4×5 por lado", "3×30 s", "2×20 m": séries de trabalho (ou todas, se não houver). */
export function seriesSummary(exercise: ExerciseLike): string {
  const all = exercise.series ?? [];
  const work = all.filter((s) => isWorkSet(s.type));
  const list = work.length ? work : all;
  if (!list.length) return exercise.name;
  const first = list[0];
  const count = exercise.groupId && exercise.rounds ? exercise.rounds : list.length;
  let goal: string;
  if (first.repsMin == null && first.reps == null && first.durationSec)
    goal = `${first.durationSec} s`;
  else if (first.repsMin == null && first.reps == null && first.distanceM)
    goal = `${first.distanceM} m`;
  else {
    const min = first.repsMin ?? first.reps ?? 0;
    const max = first.repsMax ?? min;
    goal = min === max ? `${min}` : `${min}–${max}`;
  }
  const perSide = exercise.perSide || first.perSide ? ' por lado' : '';
  return `${count}×${goal}${perSide}`;
}

/** "Afundo búlgaro 3×8 por lado". */
export function exerciseLine(exercise: ExerciseLike): string {
  return `${exercise.name} ${seriesSummary(exercise)}`;
}

// ---- Histórico (forma de HistoryService.getHistory)

interface HistorySet {
  type?: string;
  weight?: number;
  reps?: number;
  durationSec?: number;
  distanceM?: number;
  rirActual?: number;
}

export interface HistoryLike {
  sessions: Array<{
    day: string;
    status: string;
    workoutId?: unknown;
    workoutName?: string | null;
    activeSeconds?: number;
    totalSets?: number;
    ratings?: { effort?: number; sleep?: number; boxing?: number } | null;
    program?: { week?: number; deload?: boolean } | null;
    exercises: Array<{ name: string; sets: HistorySet[] }>;
  }>;
  activities: Array<{ day: string; type: string }>;
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

/** Melhor série de trabalho: "28×6", "45 s", "30 m"; com RIR quando houver. */
export function bestSetLabel(sets: HistorySet[]): string | null {
  const work = sets.filter((s) => isWorkSet(s.type) || normalizeSeriesType(s.type) === undefined);
  const list = work.length ? work : sets;
  if (!list.length) return null;
  const best = [...list].sort(
    (a, b) =>
      (b.weight ?? 0) - (a.weight ?? 0) ||
      (b.reps ?? 0) - (a.reps ?? 0) ||
      (b.durationSec ?? 0) - (a.durationSec ?? 0),
  )[0];
  let label: string;
  if (best.reps != null)
    label = best.weight ? `${fmt(best.weight)}×${best.reps}` : `${best.reps} reps`;
  else if (best.durationSec != null) label = `${best.durationSec} s`;
  else if (best.distanceM != null) label = `${best.distanceM} m`;
  else return null;
  return best.rirActual != null ? `${label} RIR ${best.rirActual}` : label;
}

/** Uma linha por sessão (mais recente primeiro) e os dias de boxe. */
export function historySummary(history: HistoryLike, maxChars = 2400): string {
  const lines: string[] = [];
  for (const s of history.sessions) {
    const parts = [s.day, s.workoutName ?? 'treino'];
    if (s.status !== 'completed') parts.push('incompleto');
    if (s.program?.deload) parts.push('deload');
    if (s.activeSeconds) parts.push(`${Math.round(s.activeSeconds / 60)} min`);
    const r = s.ratings;
    if (r && (r.effort != null || r.sleep != null || r.boxing != null)) {
      parts.push(`notas esforço ${r.effort ?? '-'} sono ${r.sleep ?? '-'} boxe ${r.boxing ?? '-'}`);
    }
    const exercises = s.exercises
      .map((e) => {
        const best = bestSetLabel(e.sets);
        return best ? `${e.name} ${best}` : null;
      })
      .filter(Boolean)
      .join('; ');
    lines.push(`- ${parts.join(' · ')}${exercises ? `: ${exercises}` : ''}`);
  }
  const boxing = history.activities.filter((a) => a.type === 'boxing').map((a) => a.day);
  if (boxing.length) lines.push(`- Boxe: ${[...new Set(boxing)].join(', ')}`);
  if (!lines.length) return 'Nenhum treino nem boxe registrado nos últimos 14 dias.';
  let text = lines.join('\n');
  if (text.length > maxChars)
    text = `${text.slice(0, maxChars).replace(/\n[^\n]*$/, '')}\n- (mais antigos omitidos)`;
  return text;
}

// ---- Plano

export interface PlanLike {
  cycleLabel?: string | null;
  queue?: Array<{ name: string; label?: string; state?: string }> | null;
  workouts: Array<{ _id: unknown; name: string; label?: string; exercises: ExerciseLike[] }>;
}

const QUEUE_STATE: Record<string, string> = {
  next: 'próximo',
  done: 'feito na semana',
  blocked: 'em descanso',
  optional: 'opcional',
  pending: 'pendente',
};

export function planSummary(plan: PlanLike, maxChars = 1800): string {
  const lines: string[] = [];
  if (plan.cycleLabel) lines.push(`Ciclo: ${plan.cycleLabel}`);
  if (plan.queue?.length) {
    lines.push(
      `Fila: ${plan.queue.map((q) => `${q.label || q.name}${q.state ? ` (${QUEUE_STATE[q.state] ?? q.state})` : ''}`).join(' → ')}`,
    );
  }
  for (const w of plan.workouts) {
    lines.push(
      `Treino ${w.label || w.name} [id ${String(w._id)}]: ${w.exercises.map(exerciseLine).join('; ')}`,
    );
  }
  if (!lines.length) return 'Nenhum treino cadastrado.';
  const text = lines.join('\n');
  return text.length > maxChars ? `${text.slice(0, maxChars)}…` : text;
}

// ---- Treino de hoje

export interface TodayLike {
  workout: { _id: unknown; name: string; label?: string; exercises: ExerciseLike[] } | null;
  /** Séries já feitas hoje por nome de exercício. */
  done: Map<string, number>;
  currentExercise?: string | null;
}

export function todaySummary(today: TodayLike): string {
  if (!today.workout) return 'Nenhum treino em andamento hoje.';
  const w = today.workout;
  const lines = [`Treino ${w.label || w.name} (workoutId ${String(w._id)}), em andamento:`];
  for (const e of w.exercises) {
    const done = today.done.get(e.name) ?? 0;
    const load = e.series?.find((s) => isWorkSet(s.type) && s.suggestedWeight)?.suggestedWeight;
    lines.push(
      `- ${exerciseLine(e)}${load ? ` · ${fmt(load)} kg` : ''} [exerciseId ${String(e._id)}]${done ? ` · ${done} séries feitas` : ''}`,
    );
  }
  if (today.currentExercise) lines.push(`Exercício atual na tela: ${today.currentExercise}.`);
  return lines.join('\n');
}

// ---- Aviso de dor (garantido pelo servidor)

export const PAIN_WARNING =
  'Atenção: se há dor ou suspeita de lesão, pare o exercício e procure um profissional.';

const PAIN_PATTERN =
  /(^|[^\p{L}])(dor|dores|doendo|doeu|dói|doi|doer|lesão|lesao|lesões|lesionei|lesionado|machuquei|machucou|machucado|machucada|contusão|contusao|distensão|distensao|estirei|estiramento|pontada|inflamad[oa]|inflamação|tendinite|torci|torção)(?=$|[^\p{L}])/iu;

/** A pergunta fala de dor ou lesão? */
export function mentionsPain(text: string): boolean {
  return PAIN_PATTERN.test(text);
}

/** A resposta já tem o parágrafo "Atenção:" (com ou sem negrito)? */
export function hasPainWarning(answer: string): boolean {
  return /(^|\n)\s*(\*\*)?atenção\s*:/iu.test(answer);
}

/**
 * Texto a acrescentar ao fim da resposta para garantir o aviso; '' se a
 * pergunta não fala de dor ou o modelo já avisou.
 */
export function painWarningSuffix(question: string, answer: string): string {
  if (!mentionsPain(question) || hasPainWarning(answer)) return '';
  const trimmed = answer.replace(/\s+$/, '');
  return `${trimmed ? '\n\n' : ''}${PAIN_WARNING}`;
}

// ---- PunchUp (boxe em casa), só leitura

export interface PunchupProgressLike {
  levelLabel: string;
  totalXp: number;
  levelXp: number;
  levelXpTarget: number;
  testUnlocked: boolean;
  week: { boxingDays: number; target: number };
  next: { title: string; slug: string } | null;
}

export interface PunchupHistoryLike {
  sessions: Array<{
    day: string;
    title: string;
    status: string;
    short: boolean;
    shadowRounds: string;
    skippedRounds?: Array<{ kind: string; round: number; title?: string }>;
    endedEarly?: boolean | null;
    workMinutes: number;
    feedback: {
      completedAll: boolean;
      breath: number;
      technique: number;
      effort: number;
      note?: string;
    } | null;
    pain: { outcome: string; note?: string } | null;
  }>;
  boxingDays: Array<{
    day: string;
    sources: string[];
    gym: { durationMin?: number | null } | null;
  }>;
}

/** "Nível Intermediário · 640/1200 XP · boxe na semana 2/3" + últimas sessões com feedback e dor. */
export function punchupSummary(
  progress: PunchupProgressLike | null,
  history: PunchupHistoryLike | null,
  max = 5,
): string {
  if (!progress) return 'Não usa o PunchUp.';
  const lines = [
    `Nível ${progress.levelLabel} · ${progress.levelXp}/${progress.levelXpTarget} XP do nível (total ${progress.totalXp})${progress.testUnlocked ? ' · prova liberada' : ''} · boxe na semana ${progress.week.boxingDays}/${progress.week.target} (academia + PunchUp)`,
  ];
  if (progress.next) lines.push(`Próxima sessão: ${progress.next.title} (${progress.next.slug}).`);
  for (const s of (history?.sessions ?? []).slice(0, max)) {
    const f = s.feedback;
    const parts = [
      `${s.day} ${s.title}${s.short ? ' (curta)' : ''}`,
      s.status === 'completed'
        ? `${s.shadowRounds} rounds, ${s.workMinutes} min de trabalho`
        : 'não concluída',
    ];
    if (s.skippedRounds?.length)
      parts.push(
        `pulou ${s.skippedRounds
          .map(
            (r) =>
              `${r.kind === 'rope' ? 'corda' : 'shadow'} ${r.round}${r.title ? ` (${r.title})` : ''}`,
          )
          .join(', ')}`,
      );
    if (s.endedEarly) parts.push('encerrou antes do fim');
    if (f)
      parts.push(
        `${f.completedAll ? 'completou' : 'não completou'} · fôlego ${f.breath} · técnica ${f.technique} · esforço ${f.effort}${f.note ? ` · "${f.note.slice(0, 80)}"` : ''}`,
      );
    if (s.pain)
      parts.push(
        `DOR (${s.pain.outcome === 'stopped' ? 'parou' : 'desconforto'})${s.pain.note ? `: ${s.pain.note.slice(0, 60)}` : ''}`,
      );
    lines.push(`- ${parts.join(' · ')}`);
  }
  const gym = (history?.boxingDays ?? []).filter((d) => d.sources.includes('gym')).slice(0, max);
  if (gym.length) {
    lines.push(
      `Boxe na academia: ${gym.map((d) => `${d.day}${d.gym?.durationMin ? ` (${d.gym.durationMin} min)` : ''}`).join(', ')}.`,
    );
  }
  return lines.join('\n');
}

// ---- Prompt de sistema

export const COACH_RULES = `Você é o Coach do Loadup, treinador de força de um atleta de boxe. Responda sempre em português do Brasil, curto e direto: no máximo 4 frases ou uma lista curta. Sem tabelas e sem títulos; use **negrito** só para o número ou exercício principal.
Siga a metodologia e o plano abaixo. Use os números do histórico; não invente cargas nem treinos.
Dor, desconforto articular ou suspeita de lesão: diga para parar o exercício e procurar um profissional, num parágrafo próprio começando com "Atenção:". Não dê diagnóstico.
Você não altera nada sozinho. Para trocar um exercício do treino, chame propose_replace_exercise: o app mostra um cartão e só o toque do usuário em "Trocar" aplica. Nunca diga que já trocou.
Use as ferramentas só quando o contexto abaixo não bastar.
O atleta também faz boxe em casa no PunchUp (só leitura para você: não altera sessões do PunchUp). A sessão do PunchUp conta como dia de boxe e substitui um boxe perdido, não entra a mais.`;

export function buildSystemPrompt(input: {
  today: string;
  weekday: string;
  plan: string;
  history: string;
  todayWorkout: string;
  punchup?: string;
}): string {
  return [
    COACH_RULES,
    `Hoje: ${input.today} (${input.weekday}), fuso de São Paulo.`,
    `## Metodologia\n${TRAINING_METHODOLOGY}`,
    `## Plano\n${input.plan}`,
    `## Últimos 14 dias\n${input.history}`,
    `## Hoje\n${input.todayWorkout}`,
    ...(input.punchup ? [`## PunchUp (boxe em casa)\n${input.punchup}`] : []),
  ].join('\n\n');
}
