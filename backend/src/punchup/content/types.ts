/**
 * Conteúdo do PunchUp como dados (etapa P0). É a fonte do seed da P1: as
 * sessões, os modelos de round e o glossário vão para coleções próprias
 * (PunchupSession, PunchupRoundTemplate...) e podem ser ajustados depois
 * pelo treinador via MCP. A metodologia está em docs/punchup-metodologia.md.
 */

export type PunchupLevel = 'beginner' | 'intermediate' | 'advanced';

/** Equipamento que adapta a sessão (chips "Corda / Halter / Nada"). */
export type PunchupEquipment = 'rope' | 'dumbbell';

/**
 * Golpes e defesas de um combo. Golpes 1–6 (numeração do glossário); o
 * sufixo "b" marca golpe no corpo (ex.: "3b"). Defesas por nome.
 */
export type PunchToken =
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '1b'
  | '2b'
  | '3b'
  | '4b'
  | '5b'
  | '6b';
export type DefenseToken = 'slip' | 'roll' | 'block' | 'pivot' | 'step' | 'angle';
export type ComboToken = PunchToken | DefenseToken;

export type SegmentType = 'free' | 'combo' | 'burst' | 'rest';

export interface RoundSegment {
  type: SegmentType;
  durationSec: number;
  /** 1 leve · 2 moderado · 3 forte. */
  intensity: 1 | 2 | 3;
  /** Combos chamados pela voz/chip neste segmento ("1-2-3b", "slip-2"). */
  combos?: string[];
}

export interface RoundTemplate {
  id: string;
  name: string;
  /** Soma das durações dos segmentos = duração do round. */
  segments: RoundSegment[];
  restBetweenRoundsSec: number;
  note?: string;
}

/** Um round de corda ou de shadow dentro de um bloco. */
export interface RoundSpec {
  title: string;
  cues: string;
  templateId: string;
  /** Combos do round (substituem os do modelo, quando há). */
  combos?: string[];
}

/** Item de bloco fora do round (aquecimento, circuito, desaquecimento). */
export interface BlockItem {
  exerciseId: string;
  /** "8", "6/lado", "20 s", "3 min". */
  target: string;
  /** Segundos, quando o item é por tempo (botão de contagem no circuito). */
  durationSec?: number;
  note?: string;
  /** Troca quando o usuário tem halter. */
  withDumbbell?: { exerciseId: string; target: string; note?: string };
}

export type BlockKind = 'warmup' | 'rope' | 'shadow' | 'circuit' | 'cooldown';

export interface SessionBlock {
  kind: BlockKind;
  title: string;
  /** warmup/circuit/cooldown: itens; rope/shadow: rounds. */
  items?: BlockItem[];
  rounds?: RoundSpec[];
  /** Circuito: número de voltas e descanso entre elas. */
  laps?: number;
  restBetweenLapsSec?: number;
  note?: string;
}

/**
 * Versão curta (~25 min): aquecimento, poucos rounds de corda e de shadow,
 * sem circuito. Índices dos rounds de shadow mantidos (temas escolhidos).
 */
export interface ShortVersion {
  ropeRounds: number;
  shadowRoundIndexes: number[];
  keepCircuit: false;
}

export interface PunchupSessionContent {
  /** Estável: referência no histórico e no MCP. */
  slug: string;
  level: PunchupLevel;
  order: number;
  isTest: boolean;
  title: string;
  theme: string;
  coachNote: string;
  blocks: SessionBlock[];
  short: ShortVersion;
}

export type GlossaryKind = 'punch' | 'defense' | 'exercise';

export interface GlossaryEntry {
  id: string;
  kind: GlossaryKind;
  name: string;
  /** Golpe: número; defesa: token usado nos combos. */
  token?: ComboToken;
  /** Golpe: trajetória do diagrama. */
  path?: 'straight' | 'hook' | 'uppercut';
  /** Golpe: mão da frente ou de trás (na guarda canhota, espelha). */
  hand?: 'lead' | 'rear';
  description: string;
  cues: string[];
  commonMistakes?: string[];
  /** Exercício: sem equipamento, corda ou halter. */
  equipment?: 'none' | 'rope' | 'dumbbell';
  /** Vazio de propósito: o dono escolhe os links (lista de busca em videoSearch). */
  videoUrl: string;
  videoSearch: string;
}

export type AchievementCategory = 'streak' | 'rounds' | 'levels' | 'gym';

export interface AchievementContent {
  id: string;
  category: AchievementCategory;
  name: string;
  /** Meta escrita no card bloqueado. */
  goal: string;
  /** Regra avaliada pelo backend (P1). */
  rule:
    | { type: 'weekStreak'; weeks: number }
    | { type: 'shadowRounds'; total: number }
    | { type: 'sessions'; total: number }
    | { type: 'levelCompleted'; level: PunchupLevel }
    | { type: 'testPassed'; total: number }
    | { type: 'gymLogs'; total: number }
    | { type: 'gymMinutesMonth'; minutes: number }
    | { type: 'fullSessionsInRow'; total: number }
    | { type: 'shortSessions'; total: number };
  /** Homenagem só em texto (sem imagem nem semelhança). */
  homage?: string;
}
