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
/**
 * Defesas e saídas nos combos. Notação da P4: sl (esquiva para a esquerda),
 * sr (esquiva para a direita), d (abaixar), roll (pêndulo), block (bloqueio);
 * na guarda canhota, o app espelha. slip, pivot, step e angle continuam
 * valendo (sessões da P0 e ajustes antigos). P5 (treinador): feint (finta)
 * e back (passo atrás), que não são defesa mas entram nos combos.
 */
export type DefenseToken =
  | 'sl'
  | 'sr'
  | 'd'
  | 'slip'
  | 'roll'
  | 'block'
  | 'pivot'
  | 'step'
  | 'angle'
  | 'feint'
  | 'back';
export type ComboToken = PunchToken | DefenseToken;

/**
 * Segmentos do round. free = shadow livre; combo = combos chamados pela voz;
 * footwork = drill de movimentação com nome; defense = defesa e contra-ataque
 * ("sl-2"); burst = explosão; rest = parado (Tabata).
 * P5 (treinador): instruction = instrução fixa na tela, sem chamadas;
 * lead = golpes livres só com a mão da frente; rear = só com a mão de trás.
 */
export type SegmentType =
  | 'free'
  | 'combo'
  | 'footwork'
  | 'defense'
  | 'burst'
  | 'rest'
  | 'instruction'
  | 'lead'
  | 'rear';

/** Quem escreveu o item: "treinador" tem prioridade no sorteio (P5). */
export type ContentSource = 'treinador';

/** Lembrete periódico da voz ("guarda alta" a cada 20 s). */
export interface SegmentReminder {
  speech: string;
  everySec: number;
}

export interface RoundSegment {
  type: SegmentType;
  durationSec: number;
  /** 1 leve · 2 moderado · 3 forte. */
  intensity: 1 | 2 | 3;
  /** Combos chamados pela voz/chip neste segmento ("1-2-3b", "slip-2"). */
  combos?: string[];
  /** Instrução grande na tela (instruction, lead, rear) ou nota de qualquer segmento. */
  text?: string;
  /** Linha de apoio embaixo da instrução. */
  detail?: string;
  /** O que a voz fala ao abrir o segmento (instruction, lead, rear). */
  speech?: string;
  /** Lembrete da voz repetido no segmento. */
  reminder?: SegmentReminder;
  /** Combos com até N ações (golpes, defesas e passos) neste segmento. */
  maxActions?: number;
  /** Só golpes 1–6 (com ou sem "b"): sem defesas, fintas nem passos (Sombra com peso). */
  punchesOnly?: boolean;
  /** Cadência própria do segmento: vale sobre a do nível e a do usuário. */
  cadence?: Cadence;
  /** Equipamento do segmento: sem ele, a tela mostra withoutText no lugar de text. */
  equipment?: PunchupEquipment;
  withoutText?: string;
}

export interface RoundTemplate {
  id: string;
  name: string;
  /** Soma das durações dos segmentos = duração do round. */
  segments: RoundSegment[];
  restBetweenRoundsSec: number;
  note?: string;
  source?: ContentSource;
}

/** Um round de corda ou de shadow dentro de um bloco. */
export interface RoundSpec {
  title: string;
  cues: string;
  templateId: string;
  /** Combos do round: têm o maior peso no sorteio dos segmentos de combo. */
  combos?: string[];
  /** Tema do round (biblioteca). Sem tema, o peso vem dos golpes dos combos do round. */
  themeId?: string;
  /**
   * Round que este substituiu (P5): o app antigo (conteúdo v1) recebe o de
   * antes, para nada mudar até ele ser atualizado.
   */
  replaces?: RoundSpec;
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

// ─────────── Biblioteca (fase P4) ───────────

/** Etiquetas que ligam combos aos temas de round (peso no sorteio). */
export type ComboTag =
  | 'jab'
  | 'direto'
  | 'cruzado'
  | 'upper'
  | 'corpo'
  | 'defesa'
  | 'angulo'
  | 'volume'
  | 'finta';

interface LibraryBase {
  /** Estável: referência no MCP e nos vídeos. */
  id: string;
  level: PunchupLevel;
  /** Vazio de propósito: o dono escolhe os links (lista de busca em videoSearch). */
  videoUrl: string;
  videoSearch: string;
  /** "treinador": peso maior no sorteio. */
  source?: ContentSource;
}

/** Combinação da biblioteca: "1-2-3b", "sl-2", "1-2-roll-2". */
export interface LibraryCombo extends LibraryBase {
  combo: string;
  note?: string;
}

/** Drill de footwork: o nome é chamado pela voz no início do segmento. */
export interface FootworkDrill extends LibraryBase {
  name: string;
  /** O que a voz fala (curto). */
  speech: string;
  description: string;
  cues: string[];
}

/** Defesa com o contra-ataque mais comum (chamado como combo: "sl-2"). */
export interface DefenseDrill extends LibraryBase {
  name: string;
  /** Golpe que a defesa evita (texto). */
  against: string;
  /** Defesa + contra, na notação dos combos. */
  counter: string;
  description: string;
}

export interface RoundTheme {
  id: string;
  level: PunchupLevel;
  name: string;
  focus: string;
  tags: ComboTag[];
}

/** Intervalo entre chamadas da voz, em segundos (sorteado entre min e max). */
export interface Cadence {
  minSec: number;
  maxSec: number;
}
