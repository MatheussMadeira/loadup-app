import { HttpException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import { MEASURE_TYPES } from '../common/exercise/measure-type';
import { toPlain } from '../common/interceptors/transform.interceptor';
import { SERIES_TYPES } from '../common/series/series-type';
import { ListCatalogQueryDto } from '../exercise-catalog/dto/catalog.dto';
import {
  DateQueryDto,
  ListRangeQueryDto,
  MAX_PROGRAM_WORKOUTS,
  UpdateProgramDto,
  WeekQueryDto,
} from '../program/dto/program.dto';
import { TrainingDomainService } from '../training-domain/training-domain.service';
import { workoutLabel } from '../workouts/workout.schema';
import {
  CreateWorkoutDto,
  ReplaceWorkoutExerciseDto,
  UpdateWorkoutDto,
  UpdateWorkoutExerciseDto,
  WorkoutExerciseDto,
} from '../workouts/dto/workout.dto';
import { TRAINING_METHODOLOGY } from './methodology';
import {
  CoachNoteDto,
  ExtraPunchDto,
  GlossaryVideoDto,
  GymBoxingDto,
  PunchupRangeQueryDto,
  RoundTemplateDto,
  TEMPLATE_ID,
  UpdatePunchupSessionDto,
} from '../punchup/punchup.dto';
import { GYM_BOXING_KINDS } from '../program/activity.schema';
import { PUNCHUP_METHODOLOGY } from './punchup-methodology';

/**
 * Ferramentas do servidor MCP (fase 3). Cada uma valida a entrada com os
 * mesmos DTOs das rotas REST e chama a TrainingDomainService: a regra de
 * negócio fica num lugar só. Independente do transporte (ver mcp.server.ts).
 */

type JsonSchema = Record<string, unknown>;

export interface ToolAnnotations {
  title: string;
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: false;
}

export interface McpTool {
  name: string;
  description: string;
  inputSchema: JsonSchema;
  annotations: ToolAnnotations;
  run(
    domain: TrainingDomainService,
    userId: string,
    args: Record<string, unknown>,
  ): Promise<unknown>;
}

export interface ToolResult {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
}

/** Erro de entrada da ferramenta (vira isError, não erro de protocolo). */
export class ToolInputError extends Error {}

// ---- Schemas

const id = (description: string): JsonSchema => ({
  type: 'string',
  pattern: '^[a-fA-F0-9]{24}$',
  description,
});
const day = (description: string): JsonSchema => ({
  type: 'string',
  pattern: '^\\d{4}-\\d{2}-\\d{2}$',
  description,
});

const SET_SCHEMA: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  description: 'Uma série. Precisa de reps (ou repsMin/repsMax), durationSec ou distanceM.',
  properties: {
    type: { type: 'string', enum: [...SERIES_TYPES], description: 'Tipo da série; padrão work.' },
    reps: {
      type: 'integer',
      minimum: 1,
      maximum: 200,
      description: 'Reps fixas (o mesmo que repsMin = repsMax).',
    },
    repsMin: { type: 'integer', minimum: 1, maximum: 200 },
    repsMax: {
      type: 'integer',
      minimum: 1,
      maximum: 200,
      description: 'Topo da faixa; ≥ repsMin.',
    },
    load: {
      type: 'number',
      minimum: 0,
      maximum: 500,
      description: 'Carga sugerida em kg (em bodyweight_reps, a carga extra; 0 = só o corpo).',
    },
    rir: { type: 'integer', minimum: 0, maximum: 10, description: 'RIR alvo.' },
    restSec: {
      type: 'integer',
      minimum: 1,
      maximum: 3600,
      description: 'Descanso depois da série, em segundos.',
    },
    durationSec: { type: 'integer', minimum: 1, maximum: 3600, description: 'Série por tempo.' },
    distanceM: { type: 'number', minimum: 1, maximum: 50000, description: 'Série por distância.' },
    perSide: { type: 'boolean', description: 'Unilateral: a série é feita de cada lado.' },
  },
};

const EXERCISE_PROPS: Record<string, JsonSchema> = {
  exercise: {
    type: 'string',
    minLength: 1,
    maxLength: 80,
    description:
      'Nome do exercício. Procura no catálogo e nos personalizados (sem acento); se não existir, cria um personalizado.',
  },
  exerciseId: id('Ou o id do exercício (list_exercises).'),
  muscleGroup: {
    type: 'string',
    minLength: 1,
    maxLength: 40,
    description: 'Grupo muscular; padrão: o do catálogo.',
  },
  sets: { type: 'array', minItems: 1, maxItems: 20, items: SET_SCHEMA },
  groupId: {
    type: 'string',
    minLength: 1,
    maxLength: 20,
    description: 'Exercícios com o mesmo groupId formam um circuito/superset.',
  },
  rounds: { type: 'integer', minimum: 1, maximum: 20, description: 'Voltas do circuito.' },
  restBetweenRoundsSec: {
    type: 'integer',
    minimum: 0,
    maximum: 3600,
    description: 'Descanso entre as voltas do circuito.',
  },
  measureType: {
    type: 'string',
    enum: [...MEASURE_TYPES],
    description: 'Como é medido; padrão: deduzido das séries (load_reps na dúvida).',
  },
  perSide: { type: 'boolean', description: 'Exercício unilateral.' },
  isMain: {
    type: 'boolean',
    description: 'Exercício principal: sobe 1 incremento no começo de cada ciclo.',
  },
  increment: {
    type: 'number',
    minimum: 0.25,
    maximum: 50,
    description: 'Incremento de progressão (kg, reps, m ou s conforme a medida).',
  },
  tip: { type: 'string', maxLength: 300 },
  videoUrl: { type: 'string', maxLength: 500 },
};

const EXERCISE_SCHEMA: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['sets'],
  properties: EXERCISE_PROPS,
};

const object = (properties: Record<string, JsonSchema>, required: string[] = []): JsonSchema => ({
  type: 'object',
  additionalProperties: false,
  properties,
  ...(required.length && { required }),
});

const WORKOUT_IDS = (description: string): JsonSchema => ({
  type: 'array',
  maxItems: MAX_PROGRAM_WORKOUTS,
  uniqueItems: true,
  items: id('Id do treino.'),
  description,
});

const PROGRAM_PROPS: Record<string, JsonSchema> = {
  name: { type: 'string', minLength: 1, maxLength: 60, description: 'Nome do programa.' },
  startDate: day(
    'Início da semana 1 do ciclo (YYYY-MM-DD, SP). Padrão: o atual; sem programa, hoje.',
  ),
  cycleWeeks: {
    type: 'integer',
    minimum: 1,
    maximum: 12,
    description:
      'Semanas por ciclo. Mudar sem mandar weeks mantém as semanas existentes (as novas entram sem RIR e sem deload).',
  },
  weeks: {
    type: 'array',
    maxItems: 12,
    description:
      'Todas as semanas do ciclo (1 a cycleWeeks, uma vez cada). volumeMultiplier < 1 = deload (0.6 é o padrão: séries de trabalho × 0,6, mesma carga). rirMin/rirMax null = sem RIR alvo.',
    items: object(
      {
        week: { type: 'integer', minimum: 1, maximum: 12 },
        rirMin: { type: ['integer', 'null'], minimum: 0, maximum: 10 },
        rirMax: {
          type: ['integer', 'null'],
          minimum: 0,
          maximum: 10,
          description: 'Padrão: igual a rirMin.',
        },
        volumeMultiplier: {
          type: 'number',
          minimum: 0.1,
          maximum: 2,
          description: '1 = normal; 0.6 = deload.',
        },
      },
      ['week', 'volumeMultiplier'],
    ),
  },
  rotation: WORKOUT_IDS(
    'A fila, na ordem (ids de list_workouts). Substitui a fila inteira. Obrigatória se o programa ainda não existe.',
  ),
  optional: WORKOUT_IDS('Treinos opcionais (fora da fila). Substitui a lista inteira.'),
  restRules: {
    type: 'array',
    maxItems: 30,
    description:
      'Regras de descanso: intervalo mínimo entre dois treinos. Substitui todas; [] = nenhuma regra. É aviso, não trava.',
    items: object(
      {
        workoutIds: {
          type: 'array',
          minItems: 2,
          maxItems: 2,
          items: id('Id do treino.'),
          description: 'O par de treinos.',
        },
        minHours: { type: 'integer', minimum: 1, maximum: 168 },
      },
      ['workoutIds', 'minHours'],
    ),
  },
  weeklySessionTarget: {
    type: 'integer',
    minimum: 1,
    maximum: 14,
    description: 'Meta de treinos por semana (seg–dom).',
  },
  active: {
    type: 'boolean',
    description: 'Liga/desliga o modo programa (desligado = ficha semanal).',
  },
};

// ---- Validação com os DTOs

function messages(errors: ValidationError[], prefix = ''): string[] {
  return errors.flatMap((e) => {
    const path = prefix ? `${prefix}.${e.property}` : e.property;
    return [
      ...Object.values(e.constraints ?? {}).map((m) => `${path}: ${m}`),
      ...messages(e.children ?? [], path),
    ];
  });
}

async function check<T extends object>(
  cls: new () => T,
  value: Record<string, unknown>,
): Promise<T> {
  const instance = plainToInstance(cls, value);
  const errors = await validate(instance, { whitelist: true, forbidNonWhitelisted: true });
  if (errors.length) throw new ToolInputError(`Entrada inválida: ${messages(errors).join('; ')}`);
  return instance;
}

function requireId(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  if (typeof value !== 'string' || !value.trim()) throw new ToolInputError(`${key} é obrigatório`);
  return value.trim();
}

const without = (args: Record<string, unknown>, ...keys: string[]) =>
  Object.fromEntries(Object.entries(args).filter(([k]) => !keys.includes(k)));

const read = (title: string): ToolAnnotations => ({
  title,
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
});
const write = (title: string, destructive = false, idempotent = false): ToolAnnotations => ({
  title,
  readOnlyHint: false,
  destructiveHint: destructive,
  idempotentHint: idempotent,
  openWorldHint: false,
});

/** Resumo de treino para listas (o completo vem em get_workout). */
function workoutSummary(w: {
  _id: unknown;
  name: string;
  label?: string;
  notes?: string;
  exercises: Array<{ _id: string; name: string; series: unknown[]; groupId?: string }>;
}) {
  return {
    _id: w._id,
    name: w.name,
    label: workoutLabel(w),
    notes: w.notes,
    exercises: w.exercises.map((e) => ({
      _id: e._id,
      name: e.name,
      sets: e.series.length,
      ...(e.groupId && { groupId: e.groupId }),
    })),
  };
}

const optional = async <T>(promise: Promise<T>): Promise<T | null> => {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof HttpException && err.getStatus() === 404) return null;
    throw err;
  }
};

// ---- PunchUp

const SLUG_SCHEMA: JsonSchema = {
  type: 'string',
  pattern: '^[a-z0-9-]{2,40}$',
  description: 'Slug da sessão (list_punchup_sessions), ex.: "int-1".',
};
const COMBOS_SCHEMA: JsonSchema = {
  type: 'array',
  maxItems: 12,
  items: { type: 'string', maxLength: 60 },
  description:
    'Combos chamados no segmento: golpes 1–6 (ou além do 6, se definidos) com "b" para corpo, e defesas e movimentos por nome (sl, sr, d, roll, block, slip, pivot, step, angle, feint = finta, back = passo atrás), separados por hífen. Ex.: "1-2-3b", "slip-2-3".',
};
const SEGMENT_SCHEMA: JsonSchema = object(
  {
    type: {
      type: 'string',
      enum: [
        'free',
        'combo',
        'footwork',
        'defense',
        'burst',
        'rest',
        'instruction',
        'lead',
        'rear',
      ],
      description:
        'Shadow livre, combo (sorteados da biblioteca), footwork (drill chamado pela voz), defesa e contra, explosão, descanso (Tabata), instruction (instrução fixa na tela, sem chamadas; pede text), lead (golpes livres só com a mão da frente) ou rear (só com a mão de trás). Blocos de 30–45 s alternando tipos, salvo pedido do treinador.',
    },
    durationSec: { type: 'integer', minimum: 5, maximum: 600 },
    intensity: { type: 'integer', enum: [1, 2, 3], description: '1 leve · 2 moderado · 3 forte.' },
    combos: COMBOS_SCHEMA,
    text: { type: 'string', maxLength: 60, description: 'Instrução grande na tela.' },
    detail: { type: 'string', maxLength: 200, description: 'Linha de apoio embaixo da instrução.' },
    speech: {
      type: 'string',
      maxLength: 40,
      description: 'O que a voz fala ao abrir o segmento (instruction, lead, rear).',
    },
    reminder: object(
      {
        speech: { type: 'string', maxLength: 40 },
        everySec: { type: 'integer', minimum: 10, maximum: 120 },
      },
      ['speech', 'everySec'],
    ),
    maxActions: {
      type: 'integer',
      minimum: 1,
      maximum: 6,
      description: 'Só combos com até N ações (golpes, defesas e passos).',
    },
    punchesOnly: {
      type: 'boolean',
      description:
        'Só golpes 1–6 (com ou sem "b"), sem defesas, fintas nem passos (ex.: Sombra com peso).',
    },
    cadence: object(
      {
        minSec: { type: 'integer', minimum: 2, maximum: 8 },
        maxSec: { type: 'integer', minimum: 2, maximum: 8 },
      },
      ['minSec', 'maxSec'],
    ),
    equipment: {
      type: 'string',
      enum: ['dumbbell'],
      description: 'Segmento com halter: sem halter na sessão, a tela mostra withoutText.',
    },
    withoutText: { type: 'string', maxLength: 60 },
  },
  ['type', 'durationSec', 'intensity'],
);
const ROUND_SCHEMA: JsonSchema = object(
  {
    title: { type: 'string', maxLength: 60 },
    cues: { type: 'string', maxLength: 300, description: 'Instrução curta do round.' },
    templateId: { type: 'string', description: 'Modelo de round (list_round_templates).' },
    combos: COMBOS_SCHEMA,
    themeId: {
      type: 'string',
      description:
        'Tema do round (list_punchup_library, themes). Dá peso aos combos do tema no sorteio.',
    },
  },
  ['title', 'cues', 'templateId'],
);
const ITEM_SCHEMA: JsonSchema = object(
  {
    exerciseId: {
      type: 'string',
      description: 'Id do exercício no glossário (get_punchup_glossary).',
    },
    target: { type: 'string', maxLength: 20, description: '"8", "6/lado", "20 s", "3 min".' },
    durationSec: {
      type: 'integer',
      minimum: 5,
      maximum: 900,
      description: 'Quando o item é por tempo.',
    },
    note: { type: 'string', maxLength: 200 },
    withDumbbell: object(
      { exerciseId: { type: 'string' }, target: { type: 'string' }, note: { type: 'string' } },
      ['exerciseId', 'target'],
    ),
  },
  ['exerciseId', 'target'],
);
const BLOCK_SCHEMA: JsonSchema = object(
  {
    kind: { type: 'string', enum: ['warmup', 'rope', 'shadow', 'circuit', 'cooldown'] },
    title: { type: 'string', maxLength: 60 },
    rounds: { type: 'array', maxItems: 12, items: ROUND_SCHEMA, description: 'Corda e shadow.' },
    items: {
      type: 'array',
      maxItems: 20,
      items: ITEM_SCHEMA,
      description: 'Aquecimento, circuito e desaquecimento.',
    },
    laps: { type: 'integer', minimum: 1, maximum: 6, description: 'Voltas do circuito.' },
    restBetweenLapsSec: { type: 'integer', minimum: 0, maximum: 600 },
    note: { type: 'string', maxLength: 300 },
  },
  ['kind', 'title'],
);

const PUNCHUP_TOOLS: McpTool[] = [
  {
    name: 'get_punchup_methodology',
    description:
      'Metodologia do PunchUp (módulo de boxe em casa): estrutura da sessão, formatos de round, progressão por nível, recuperação, quando reduzir, XP e regras com a musculação. Leia antes de ajustar sessões.',
    inputSchema: object({}),
    annotations: read('Metodologia do PunchUp'),
    run: async () => ({ methodology: PUNCHUP_METHODOLOGY }),
  },
  {
    name: 'list_punchup_sessions',
    description:
      'Sessões do PunchUp por nível (Iniciante, Intermediário, Avançado; cada um com a prova): slug, título, tema, nota do treinador, duração estimada (completa e curta) e se foi ajustada.',
    inputSchema: object({
      level: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'] },
    }),
    annotations: read('Sessões do PunchUp'),
    run: (domain, userId, args) =>
      domain.listPunchupSessions(
        userId,
        typeof args.level === 'string' ? (args.level as 'beginner') : undefined,
      ),
  },
  {
    name: 'get_punchup_session',
    description:
      'Uma sessão do PunchUp completa: blocos (aquecimento, corda, shadow, circuito, desaquecimento), rounds com tema, combos e modelo, a versão curta, estimativas e os modelos de round usados.',
    inputSchema: object({ slug: SLUG_SCHEMA }, ['slug']),
    annotations: read('Sessão do PunchUp'),
    run: (domain, userId, args) => domain.getPunchupSession(userId, requireId(args, 'slug')),
  },
  {
    name: 'list_round_templates',
    description:
      'Modelos de round (segmentos livre/combo/explosão/descanso, duração, intensidade e descanso entre rounds), os do conteúdo base e os do usuário (custom), com quem editou por último.',
    inputSchema: object({}),
    annotations: read('Modelos de round'),
    run: (domain, userId) => domain.listRoundTemplates(userId),
  },
  {
    name: 'get_punchup_glossary',
    description:
      'Glossário do PunchUp: golpes 1–6, defesas e exercícios (id, descrição, vídeo do YouTube se houver, termo de busca sugerido) e os golpes além do 6.',
    inputSchema: object({}),
    annotations: read('Glossário do PunchUp'),
    run: (domain, userId) => domain.getPunchupGlossary(userId),
  },
  {
    name: 'get_punchup_history',
    description:
      'Sessões do PunchUp feitas num intervalo (padrão: últimos 30 dias, máximo 366): versão, rounds, rounds pulados (corda/shadow e número), se encerrou antes do fim, tempo de trabalho, feedback (completou, fôlego, técnica, esforço, nota), dor, XP; e os dias de boxe (academia com detalhes, PunchUp).',
    inputSchema: object({
      from: day('Início (YYYY-MM-DD, SP).'),
      to: day('Fim (YYYY-MM-DD); padrão hoje.'),
    }),
    annotations: read('Histórico do PunchUp'),
    async run(domain, userId, args) {
      return domain.getPunchupHistory(userId, await check(PunchupRangeQueryDto, args));
    },
  },
  {
    name: 'get_punchup_progress',
    description:
      'Progresso no PunchUp: nível, XP total e do nível (meta), se a prova está liberada e o que falta, a trilha com o estado de cada sessão, conquistas e a semana de boxe (academia + PunchUp, meta separada da força).',
    inputSchema: object({}),
    annotations: read('Progresso no PunchUp'),
    run: (domain, userId) => domain.getPunchupProgress(userId),
  },
  {
    name: 'upsert_round_template',
    description:
      'Cria um modelo de round ou substitui um existente (mesmo templateId; um modelo do conteúdo base fica substituído para este usuário). A soma dos segmentos é a duração do round (até 10 min). Os rounds que usam o modelo mudam em todas as sessões. Mostre o modelo e confirme com o usuário antes.',
    inputSchema: object(
      {
        templateId: {
          type: 'string',
          pattern: TEMPLATE_ID.source,
          description: 'Id: minúsculas, números e hífen. Ex.: "r3-coach-1".',
        },
        name: {
          type: 'string',
          minLength: 1,
          maxLength: 60,
          description: 'Ex.: "3:00 com explosão final · 1:00".',
        },
        segments: { type: 'array', minItems: 1, maxItems: 30, items: SEGMENT_SCHEMA },
        restBetweenRoundsSec: { type: 'integer', minimum: 0, maximum: 600 },
        note: { type: 'string', maxLength: 300 },
      },
      ['templateId', 'name', 'segments', 'restBetweenRoundsSec'],
    ),
    annotations: write('Criar ou substituir modelo de round', true, true),
    async run(domain, userId, args) {
      const templateId = requireId(args, 'templateId');
      if (!TEMPLATE_ID.test(templateId))
        throw new ToolInputError('templateId: minúsculas, números e hífen (2 a 40)');
      const dto = await check(RoundTemplateDto, without(args, 'templateId'));
      return domain.upsertRoundTemplate(userId, templateId, dto, 'claude');
    },
  },
  {
    name: 'update_punchup_session',
    description:
      'Ajusta uma sessão do PunchUp: título, tema, nota do treinador, blocos (rounds com tema, combos e modelo; itens do circuito) e a versão curta. Só os campos enviados mudam; blocks substitui todos os blocos (aquecimento sempre o primeiro, desaquecimento o último). reset: true volta ao conteúdo base. Mostre o que muda e confirme com o usuário antes.',
    inputSchema: object(
      {
        slug: SLUG_SCHEMA,
        title: { type: 'string', minLength: 1, maxLength: 80 },
        theme: { type: 'string', maxLength: 160 },
        coachNote: { type: 'string', maxLength: 1000 },
        blocks: { type: 'array', minItems: 2, maxItems: 10, items: BLOCK_SCHEMA },
        short: object(
          {
            ropeRounds: { type: 'integer', minimum: 0, maximum: 12 },
            shadowRoundIndexes: {
              type: 'array',
              items: { type: 'integer', minimum: 0 },
              description: 'Índices (a partir de 0) dos rounds de shadow mantidos.',
            },
            keepCircuit: { type: 'boolean', enum: [false] },
          },
          ['ropeRounds', 'shadowRoundIndexes'],
        ),
        reset: { type: 'boolean' },
      },
      ['slug'],
    ),
    annotations: write('Ajustar sessão do PunchUp', true, true),
    async run(domain, userId, args) {
      const slug = requireId(args, 'slug');
      const dto = await check(UpdatePunchupSessionDto, without(args, 'slug'));
      if (dto.short) dto.short = { ...dto.short, keepCircuit: false };
      return domain.updatePunchupSession(userId, slug, dto, 'claude');
    },
  },
  {
    name: 'set_coach_note',
    description:
      'Deixa a nota do treinador numa sessão do PunchUp (aparece no card do próximo treino e no "Antes do treino", marcada como do treinador via Claude). Substitui a nota anterior.',
    inputSchema: object(
      { slug: SLUG_SCHEMA, text: { type: 'string', minLength: 1, maxLength: 1000 } },
      ['slug', 'text'],
    ),
    annotations: write('Nota do treinador', false, true),
    async run(domain, userId, args) {
      const dto = await check(CoachNoteDto, { text: args.text });
      return domain.setPunchupCoachNote(userId, requireId(args, 'slug'), dto.text);
    },
  },
  {
    name: 'log_gym_boxing',
    description:
      'Registra o boxe na academia de um dia (o mesmo registro do "fiz boxe hoje"; repetir no mesmo dia substitui os detalhes): duração, o que fez, se foi mais intenso, se sentiu progresso, notas. Vale XP (1/min, mínimo 30, +15 se mais intenso, até 120 por dia).',
    inputSchema: object({
      date: day('Dia (YYYY-MM-DD, SP); padrão hoje.'),
      durationMin: { type: 'integer', minimum: 1, maximum: 600 },
      activities: {
        type: 'array',
        uniqueItems: true,
        items: { type: 'string', enum: [...GYM_BOXING_KINDS] },
        description: 'technique, pads (manopla), bag (saco), sparring, conditioning.',
      },
      moreIntense: { type: 'boolean' },
      progress: {
        type: 'string',
        enum: ['yes', 'some', 'no'],
        description: 'Sentiu progresso? yes (sim), some (um pouco), no (não).',
      },
      notes: { type: 'string', maxLength: 500 },
    }),
    annotations: write('Registrar boxe na academia', false, true),
    async run(domain, userId, args) {
      return domain.logGymBoxing(userId, await check(GymBoxingDto, args));
    },
  },
  {
    name: 'set_glossary_video',
    description:
      'Põe (ou tira, com url vazia) o vídeo de exemplo de um item do glossário ou da biblioteca do PunchUp (combos, drills, defesas). Só links do YouTube: https://www.youtube.com/... ou https://youtu.be/... Ids em get_punchup_glossary e list_punchup_library.',
    inputSchema: object(
      {
        itemId: {
          type: 'string',
          pattern: '^[a-z0-9-]{2,60}$',
          description: 'Id do item (get_punchup_glossary).',
        },
        url: { type: 'string', maxLength: 300, description: 'Link do YouTube; "" tira o vídeo.' },
      },
      ['itemId', 'url'],
    ),
    annotations: write('Vídeo do glossário', false, true),
    async run(domain, userId, args) {
      const dto = await check(GlossaryVideoDto, { url: args.url });
      return domain.setGlossaryVideo(userId, requireId(args, 'itemId'), dto.url);
    },
  },
  {
    name: 'list_punchup_library',
    description:
      'Biblioteca do PunchUp de onde o app sorteia as chamadas do round: combos por nível (notação 1–6, "b" no corpo, defesas sl/sr/d/roll/block), drills de footwork (nome falado pela voz), defesas com o contra-ataque e temas de round; com active (desativado não é sorteado), custom (criado pelo treinador) e a cadência por nível.',
    inputSchema: object({
      kind: { type: 'string', enum: ['combo', 'drill', 'defense'] },
      level: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'] },
    }),
    annotations: read('Biblioteca do PunchUp'),
    run: (domain, userId, args) =>
      domain.getPunchupLibrary(userId, {
        kind: typeof args.kind === 'string' ? (args.kind as 'combo') : undefined,
        level: typeof args.level === 'string' ? (args.level as 'beginner') : undefined,
      }),
  },
  {
    name: 'upsert_punchup_library_item',
    description:
      'Adiciona (sem id) ou edita (com id) um item da biblioteca do PunchUp. combo: level, combo ("1-2-3b", "sl-2", "feint-2", "1-back-1-2"), note. drill: level, name, speech (o que a voz fala, curto), description, cues. defense: level, name, against (golpe evitado), counter (começa pela defesa: "sr-3-2"), description. Todos aceitam videoSearch; o vídeo vai por set_glossary_video com o id do item. Na edição, só os campos enviados mudam.',
    inputSchema: object(
      {
        kind: { type: 'string', enum: ['combo', 'drill', 'defense'] },
        id: {
          type: 'string',
          pattern: '^[a-z0-9-]{2,60}$',
          description: 'Id do item para editar (list_punchup_library). Sem id, cria.',
        },
        level: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'] },
        combo: { type: 'string', maxLength: 60 },
        note: { type: 'string', maxLength: 200 },
        name: { type: 'string', maxLength: 40 },
        speech: { type: 'string', maxLength: 30 },
        description: { type: 'string', maxLength: 300 },
        cues: { type: 'array', maxItems: 5, items: { type: 'string', maxLength: 120 } },
        against: { type: 'string', maxLength: 40 },
        counter: { type: 'string', maxLength: 60 },
        videoSearch: { type: 'string', maxLength: 120 },
        source: {
          type: 'string',
          enum: ['treinador', 'none'],
          description:
            '"treinador": item do treinador, com peso maior no sorteio. "none" tira a marca.',
        },
      },
      ['kind'],
    ),
    annotations: write('Item da biblioteca', false, true),
    async run(domain, userId, args) {
      const kind = args.kind as 'combo' | 'drill' | 'defense';
      if (!['combo', 'drill', 'defense'].includes(kind))
        throw new ToolInputError('kind: combo, drill ou defense');
      const data: Record<string, unknown> = {};
      for (const key of [
        'level',
        'combo',
        'note',
        'name',
        'speech',
        'description',
        'cues',
        'against',
        'counter',
        'videoSearch',
      ]) {
        if (args[key] !== undefined) data[key] = args[key];
      }
      if (args.source !== undefined) data.source = args.source === 'none' ? null : args.source;
      const id = typeof args.id === 'string' && args.id ? requireId(args, 'id') : undefined;
      return domain.upsertPunchupLibraryItem(userId, { kind, id, data });
    },
  },
  {
    name: 'set_punchup_library_item_active',
    description:
      'Desativa (active false: o app para de sortear o item) ou reativa um item da biblioteca do PunchUp. Não apaga: o histórico e o vídeo continuam.',
    inputSchema: object(
      {
        kind: { type: 'string', enum: ['combo', 'drill', 'defense'] },
        id: { type: 'string', pattern: '^[a-z0-9-]{2,60}$' },
        active: { type: 'boolean' },
      },
      ['kind', 'id', 'active'],
    ),
    annotations: write('Ativar ou desativar item', false, true),
    async run(domain, userId, args) {
      const kind = args.kind as 'combo' | 'drill' | 'defense';
      if (!['combo', 'drill', 'defense'].includes(kind))
        throw new ToolInputError('kind: combo, drill ou defense');
      if (typeof args.active !== 'boolean') throw new ToolInputError('active: true ou false');
      return domain.setPunchupLibraryItemActive(userId, kind, requireId(args, 'id'), args.active);
    },
  },
  {
    name: 'set_punchup_cadence',
    description:
      'Cadência padrão das chamadas da voz num nível: intervalo sorteado entre minSec e maxSec (2 a 8 s). Padrão: Iniciante 4–5, Intermediário 3–4, Avançado 2–3. minSec e maxSec null voltam ao padrão. O usuário ainda pode escolher outra nas configurações do app.',
    inputSchema: object(
      {
        level: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'] },
        minSec: { type: ['integer', 'null'], minimum: 2, maximum: 8 },
        maxSec: { type: ['integer', 'null'], minimum: 2, maximum: 8 },
      },
      ['level', 'minSec', 'maxSec'],
    ),
    annotations: write('Cadência por nível', false, true),
    async run(domain, userId, args) {
      const num = (v: unknown) => (v === null ? null : typeof v === 'number' ? v : NaN);
      return domain.setPunchupLevelCadence(
        userId,
        args.level as 'beginner',
        num(args.minSec) as number | null,
        num(args.maxSec) as number | null,
      );
    },
  },
  {
    name: 'set_extra_punch',
    description:
      'Define a numeração dos golpes além do 6 (do treinador): número de 7 a 20, nome e descrição. Sem nome, remove o golpe (recusa se ainda está em algum combo). Depois de definido, o número pode entrar nos combos.',
    inputSchema: object(
      {
        number: { type: 'integer', minimum: 7, maximum: 20 },
        name: {
          type: 'string',
          maxLength: 40,
          description: 'Ex.: "Cruzado no corpo trocando o nível". Vazio remove.',
        },
        description: { type: 'string', maxLength: 300 },
      },
      ['number'],
    ),
    annotations: write('Golpe além do 6', false, true),
    async run(domain, userId, args) {
      return domain.setExtraPunch(userId, await check(ExtraPunchDto, args));
    },
  },
];

export const MCP_TOOLS: McpTool[] = [
  {
    name: 'get_training_plan',
    description:
      'Metodologia do atleta (princípios, organização da semana, periodização, progressão, monitoramento) e o plano atual: programa, ciclo e semana de hoje, fila de treinos e o resumo de cada treino. Leia antes de montar ou ajustar treinos.',
    inputSchema: object({}),
    annotations: read('Plano e metodologia'),
    async run(domain, userId) {
      const [queue, workouts] = await Promise.all([
        optional(domain.getQueue(userId)),
        domain.listWorkouts(userId),
      ]);
      return {
        methodology: TRAINING_METHODOLOGY,
        programMode: queue
          ? 'programa (fila de treinos sem dia fixo)'
          : 'ficha semanal (modo programa desligado)',
        program: queue,
        workouts: workouts.map(workoutSummary),
      };
    },
  },
  {
    name: 'list_exercises',
    description:
      'Busca exercícios no catálogo e nos personalizados do usuário (sem diferenciar acento e maiúsculas). Use o id em get_progress/get_suggestion ou em add_exercise_to_workout.',
    inputSchema: object({
      query: { type: 'string', maxLength: 80, description: 'Trecho do nome.' },
      limit: { type: 'integer', minimum: 1, maximum: 200 },
    }),
    annotations: read('Buscar exercícios'),
    async run(domain, userId, args) {
      const dto = await check(ListCatalogQueryDto, { q: args.query, limit: args.limit });
      return domain.listExercises(userId, dto.q, dto.limit ?? 50);
    },
  },
  {
    name: 'list_workouts',
    description:
      'Lista os treinos do usuário (nome, rótulo, notas e exercícios resumidos). Para séries, cargas e ids internos use get_workout.',
    inputSchema: object({}),
    annotations: read('Listar treinos'),
    async run(domain, userId) {
      return (await domain.listWorkouts(userId)).map(workoutSummary);
    },
  },
  {
    name: 'get_workout',
    description:
      'Um treino completo: exercícios (com o _id interno usado nas outras ferramentas), séries, faixas de reps, RIR, descanso, cargas sugeridas, circuitos e tipo de medida.',
    inputSchema: object({ workoutId: id('Id do treino.') }, ['workoutId']),
    annotations: read('Ver treino'),
    run: (domain, userId, args) => domain.getWorkout(userId, requireId(args, 'workoutId')),
  },
  {
    name: 'create_workout',
    description:
      'Cria um treino com nome livre e rótulo curto opcional (ex.: "A"). Exercícios pelo nome ou id; nomes fora do catálogo viram exercícios personalizados. Não entra na fila do programa sozinho.',
    inputSchema: object(
      {
        name: { type: 'string', minLength: 1, maxLength: 60 },
        label: {
          type: 'string',
          minLength: 1,
          maxLength: 4,
          description: 'Rótulo curto; padrão: deduzido do nome.',
        },
        notes: { type: 'string', maxLength: 500 },
        exercises: { type: 'array', maxItems: 30, items: EXERCISE_SCHEMA },
      },
      ['name'],
    ),
    annotations: write('Criar treino'),
    async run(domain, userId, args) {
      return domain.createWorkout(userId, await check(CreateWorkoutDto, args));
    },
  },
  {
    name: 'update_workout',
    description:
      'Altera nome, rótulo, notas ou a ordem dos exercícios de um treino. Enviar `exercises` SUBSTITUI a lista inteira (os exercícios ganham ids novos e as cargas sugeridas recomeçam): para mexer num exercício só, prefira update_workout_exercise. Confirme com o usuário antes de substituir.',
    inputSchema: object(
      {
        workoutId: id('Id do treino.'),
        name: { type: 'string', minLength: 1, maxLength: 60 },
        label: { type: 'string', minLength: 1, maxLength: 4 },
        notes: { type: 'string', maxLength: 500 },
        exercises: {
          type: 'array',
          maxItems: 30,
          items: EXERCISE_SCHEMA,
          description: 'Substitui todos os exercícios.',
        },
        exerciseOrder: {
          type: 'array',
          maxItems: 30,
          items: { type: 'string' },
          description: 'Os _id de todos os exercícios, na ordem nova.',
        },
      },
      ['workoutId'],
    ),
    annotations: write('Alterar treino', true),
    async run(domain, userId, args) {
      return domain.updateWorkout(
        userId,
        requireId(args, 'workoutId'),
        await check(UpdateWorkoutDto, without(args, 'workoutId')),
      );
    },
  },
  {
    name: 'add_exercise_to_workout',
    description:
      'Acrescenta um exercício no fim do treino, com as séries (tipo, reps ou faixa, carga, RIR, descanso, tempo, distância, por lado), o tipo de medida e, se for o caso, o circuito.',
    inputSchema: {
      ...EXERCISE_SCHEMA,
      properties: { workoutId: id('Id do treino.'), ...EXERCISE_PROPS },
      required: ['workoutId', 'sets'],
    },
    annotations: write('Adicionar exercício'),
    async run(domain, userId, args) {
      return domain.addExerciseToWorkout(
        userId,
        requireId(args, 'workoutId'),
        await check(WorkoutExerciseDto, without(args, 'workoutId')),
      );
    },
  },
  {
    name: 'update_workout_exercise',
    description:
      'Altera um exercício do treino (pelo _id interno de get_workout): séries (substitui as séries dele), grupo muscular, circuito, voltas, descanso entre voltas, medida, lado, principal, incremento ou dica. Só os campos enviados mudam.',
    inputSchema: object(
      {
        workoutId: id('Id do treino.'),
        exerciseId: {
          type: 'string',
          description: '_id do exercício dentro do treino (get_workout).',
        },
        sets: { type: 'array', minItems: 1, maxItems: 20, items: SET_SCHEMA },
        muscleGroup: EXERCISE_PROPS.muscleGroup,
        groupId: { type: 'string', maxLength: 20, description: '"" tira do circuito.' },
        rounds: EXERCISE_PROPS.rounds,
        restBetweenRoundsSec: EXERCISE_PROPS.restBetweenRoundsSec,
        measureType: EXERCISE_PROPS.measureType,
        perSide: EXERCISE_PROPS.perSide,
        isMain: EXERCISE_PROPS.isMain,
        increment: EXERCISE_PROPS.increment,
        tip: { type: 'string', maxLength: 300, description: '"" apaga a dica.' },
      },
      ['workoutId', 'exerciseId'],
    ),
    annotations: write('Alterar exercício do treino', false, true),
    async run(domain, userId, args) {
      return domain.updateWorkoutExercise(
        userId,
        requireId(args, 'workoutId'),
        requireId(args, 'exerciseId'),
        await check(UpdateWorkoutExerciseDto, without(args, 'workoutId', 'exerciseId')),
      );
    },
  },
  {
    name: 'remove_workout_exercise',
    description:
      'Tira um exercício do treino (pelo _id interno). Apaga as séries planejadas e as cargas sugeridas dele. Confirme com o usuário antes.',
    inputSchema: object(
      {
        workoutId: id('Id do treino.'),
        exerciseId: { type: 'string', description: '_id do exercício dentro do treino.' },
      },
      ['workoutId', 'exerciseId'],
    ),
    annotations: write('Remover exercício do treino', true, true),
    run: (domain, userId, args) =>
      domain.removeWorkoutExercise(
        userId,
        requireId(args, 'workoutId'),
        requireId(args, 'exerciseId'),
      ),
  },
  {
    name: 'delete_workout',
    description:
      'Apaga um treino. O histórico das sessões feitas continua. Recusa se o treino estiver no programa. Confirme com o usuário antes.',
    inputSchema: object({ workoutId: id('Id do treino.') }, ['workoutId']),
    annotations: write('Apagar treino', true, true),
    run: (domain, userId, args) => domain.deleteWorkout(userId, requireId(args, 'workoutId')),
  },
  {
    name: 'update_program',
    description:
      'Cria ou altera o programa: fila de treinos (ordem), opcionais, semanas do ciclo com RIR alvo e deload, meta semanal e regras de descanso entre pares de treinos. Só os campos enviados mudam; listas enviadas substituem as atuais. Sem programa ainda, informe rotation (o modo programa liga). Mostre o que vai mudar e confirme com o usuário antes.',
    inputSchema: object(PROGRAM_PROPS),
    annotations: write('Alterar programa', true, true),
    async run(domain, userId, args) {
      return domain.updateProgram(userId, await check(UpdateProgramDto, args));
    },
  },
  {
    name: 'replace_exercise',
    description:
      'Troca um exercício do treino (pelo _id interno de get_workout) por outro, mantendo a posição, as séries, o circuito e o "principal". A carga sugerida não passa (era do antigo); o histórico do antigo continua guardado. Novo exercício pelo nome (fora do catálogo vira personalizado) ou pelo id. Confirme com o usuário antes.',
    inputSchema: object(
      {
        workoutId: id('Id do treino.'),
        exerciseId: {
          type: 'string',
          description: '_id do exercício a trocar, dentro do treino (get_workout).',
        },
        newExercise: {
          type: 'string',
          minLength: 1,
          maxLength: 80,
          description: 'Nome do novo exercício.',
        },
        newExerciseId: id('Ou o id do novo exercício (list_exercises).'),
        muscleGroup: {
          type: 'string',
          minLength: 1,
          maxLength: 40,
          description: 'Grupo muscular do novo; padrão: o do catálogo.',
        },
      },
      ['workoutId', 'exerciseId'],
    ),
    annotations: write('Trocar exercício', true),
    async run(domain, userId, args) {
      const dto = await check(ReplaceWorkoutExerciseDto, {
        exercise: args.newExercise,
        exerciseId: args.newExerciseId,
        muscleGroup: args.muscleGroup,
      });
      return domain.replaceWorkoutExercise(
        userId,
        requireId(args, 'workoutId'),
        requireId(args, 'exerciseId'),
        dto,
      );
    },
  },
  {
    name: 'reorder_workout_exercises',
    description:
      'Reordena os exercícios de um treino: os _id de TODOS os exercícios (get_workout), na ordem nova. Séries e cargas não mudam.',
    inputSchema: object(
      {
        workoutId: id('Id do treino.'),
        exerciseOrder: {
          type: 'array',
          minItems: 1,
          maxItems: 30,
          uniqueItems: true,
          items: { type: 'string' },
          description: 'Os _id de todos os exercícios, na ordem nova.',
        },
      },
      ['workoutId', 'exerciseOrder'],
    ),
    annotations: write('Reordenar exercícios', false, true),
    async run(domain, userId, args) {
      const dto = await check(UpdateWorkoutDto, { exerciseOrder: args.exerciseOrder });
      if (!dto.exerciseOrder?.length) throw new ToolInputError('exerciseOrder é obrigatório');
      return domain.updateWorkout(userId, requireId(args, 'workoutId'), {
        exerciseOrder: dto.exerciseOrder,
      });
    },
  },
  {
    name: 'create_program_from_sheet',
    description:
      'Cria um treino para cada dia de treino da ficha semanal (com exercícios), na ordem da ficha: nome do dia ("Segunda"...), rótulos A, B, C... e as mesmas séries. Os treinos entram no fim da fila do programa (sem programa, cria um com eles e liga o modo programa). A ficha não muda.',
    inputSchema: object({}),
    annotations: write('Criar programa a partir da ficha'),
    async run(domain, userId) {
      const { workouts, program } = await domain.createProgramFromSheet(userId);
      return { workouts: workouts.map((w) => workoutSummary(w.toObject())), program };
    },
  },
  {
    name: 'get_history',
    description:
      'Sessões feitas num intervalo (padrão: últimos 30 dias, máximo 366): séries, cargas, reps, RIR, volume, notas de esforço/sono/boxe e dias de boxe.',
    inputSchema: object({
      from: day('Início (YYYY-MM-DD, dia de SP).'),
      to: day('Fim (YYYY-MM-DD); padrão hoje.'),
    }),
    annotations: read('Histórico'),
    async run(domain, userId, args) {
      const dto = await check(ListRangeQueryDto, args);
      return domain.getHistory(userId, { from: dto.from, to: dto.to });
    },
  },
  {
    name: 'get_progress',
    description:
      'Evolução de um exercício (id de list_exercises) por sessão: melhor série de trabalho, e1RM, volume, semanas de deload e rótulo do ciclo, além do recorde.',
    inputSchema: object({ exerciseId: id('Id do exercício (catálogo ou personalizado).') }, [
      'exerciseId',
    ]),
    annotations: read('Progresso do exercício'),
    run: (domain, userId, args) => domain.getProgress(userId, requireId(args, 'exerciseId')),
  },
  {
    name: 'get_weekly_sets_by_muscle',
    description:
      'Séries por grupo muscular na semana (seg–dom) de um dia: contam work, failure e drop. Alvo 10–12 por grande grupo.',
    inputSchema: object({ week: day('Qualquer dia da semana (YYYY-MM-DD); padrão esta semana.') }),
    annotations: read('Volume semanal por músculo'),
    async run(domain, userId, args) {
      return domain.getWeeklySetsByMuscle(userId, (await check(WeekQueryDto, args)).week);
    },
  },
  {
    name: 'get_queue',
    description:
      'Fila do programa: cada treino com o estado (done, next, blocked, optional, pending). "blocked" é aviso da regra de descanso (ex.: "Liberado quinta · 48 h depois do A"), não trava.',
    inputSchema: object({}),
    annotations: read('Fila de treinos'),
    run: (domain, userId) => domain.getQueue(userId),
  },
  {
    name: 'get_current_cycle',
    description:
      'Ciclo e semana do programa (a semana anda pelos treinos: uma volta inteira da fila A, B, C… vira a semana; dias sem treinar não contam): treinos feitos na semana, RIR alvo, deload, treinos até o deload e se é começo de ciclo (+1 incremento nos principais).',
    inputSchema: object({ date: day('Dia (YYYY-MM-DD); padrão hoje.') }),
    annotations: read('Ciclo atual'),
    async run(domain, userId, args) {
      return domain.getCurrentCycle(userId, (await check(DateQueryDto, args)).date);
    },
  },
  {
    name: 'get_week_summary',
    description:
      'Resumo da semana (seg–dom, SP) de um dia: treinos por dia, dias de boxe, dias livres e a meta semanal.',
    inputSchema: object({ date: day('Qualquer dia da semana (YYYY-MM-DD); padrão hoje.') }),
    annotations: read('Resumo da semana'),
    async run(domain, userId, args) {
      return domain.getWeekSummary(userId, (await check(DateQueryDto, args)).date);
    },
  },
  {
    name: 'get_suggestion',
    description:
      'Sugestão de carga de um exercício (id de list_exercises): a última série de trabalho e a próxima meta, ex. "Última vez: 24 kg × 6 · subir para 26", com o motivo.',
    inputSchema: object({ exerciseId: id('Id do exercício.') }, ['exerciseId']),
    annotations: read('Sugestão de carga'),
    run: (domain, userId, args) => domain.getSuggestion(userId, requireId(args, 'exerciseId')),
  },
  {
    name: 'get_cut_recommendation',
    description:
      'Regra de corte pelas notas de boxe: 2 notas ≤ 5 seguidas → cortar os circuitos; se continuar → também os acessórios. Diz quais exercícios de quais treinos.',
    inputSchema: object({}),
    annotations: read('Recomendação de corte'),
    run: (domain, userId) => domain.getCutRecommendation(userId),
  },
  // ---- Fase P: PunchUp (módulo de boxe). O treinador ajusta pelo Claude.
  ...PUNCHUP_TOOLS,
];

/** Executa a ferramenta e formata o resultado do MCP. Erros de negócio e de entrada viram isError. */
export async function callTool(
  domain: TrainingDomainService,
  userId: string,
  name: string,
  args: unknown,
): Promise<ToolResult | null> {
  const tool = MCP_TOOLS.find((t) => t.name === name);
  if (!tool) return null;
  const input =
    args && typeof args === 'object' && !Array.isArray(args)
      ? (args as Record<string, unknown>)
      : {};
  try {
    const result = await tool.run(domain, userId, input);
    return { content: [{ type: 'text', text: JSON.stringify(toPlain(result)) }] };
  } catch (err) {
    if (err instanceof ToolInputError)
      return { content: [{ type: 'text', text: err.message }], isError: true };
    if (err instanceof HttpException) {
      const body = err.getResponse();
      const message =
        typeof body === 'object' && body && 'message' in body
          ? (body as { message: unknown }).message
          : err.message;
      const code =
        typeof body === 'object' && body && 'code' in body
          ? (body as { code: unknown }).code
          : undefined;
      const text = `${code ? `${code}: ` : ''}${Array.isArray(message) ? message.join('; ') : String(message)}`;
      return { content: [{ type: 'text', text }], isError: true };
    }
    throw err;
  }
}

export function listTools() {
  return MCP_TOOLS.map(({ name, description, inputSchema, annotations }) => ({
    name,
    title: annotations.title,
    description,
    inputSchema,
    annotations,
  }));
}
