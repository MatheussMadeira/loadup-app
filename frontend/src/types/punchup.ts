/**
 * PunchUp (módulo de boxe). Espelha as respostas de /punchup (backend
 * src/punchup): conteúdo para treinar offline, progresso e sessões.
 */

export type PunchupLevel = "beginner" | "intermediate" | "advanced";
export type PunchupEquipment = "rope" | "dumbbell";
export type PunchupStance = "orthodox" | "southpaw";
/**
 * free = shadow livre; footwork = drill chamado pela voz; defense = defesa e contra (P4).
 * P5 (treinador): instruction = instrução fixa na tela; lead = só a mão da frente; rear = só a de trás.
 */
export type SegmentType =
  | "free"
  | "combo"
  | "footwork"
  | "defense"
  | "burst"
  | "rest"
  | "instruction"
  | "lead"
  | "rear";
/** "treinador": peso maior no sorteio (P5). */
export type ContentSource = "treinador";
export type BlockKind = "warmup" | "rope" | "shadow" | "circuit" | "cooldown";

export interface RoundSegment {
  type: SegmentType;
  durationSec: number;
  intensity: 1 | 2 | 3;
  combos?: string[];
  /** Instrução grande na tela (instruction, lead, rear) ou nota do segmento. */
  text?: string;
  detail?: string;
  /** Fala ao abrir o segmento. */
  speech?: string;
  /** Lembrete da voz a cada everySec segundos. */
  reminder?: { speech: string; everySec: number };
  /** Só combos com até N ações. */
  maxActions?: number;
  /** Só golpes 1–6 (com ou sem "b"): sem defesas, fintas nem passos. */
  punchesOnly?: boolean;
  /** Cadência própria do segmento (vale sobre a do nível e a do usuário). */
  cadence?: Cadence;
  /** Segmento com halter: sem halter na sessão, vale withoutText. */
  equipment?: "dumbbell";
  withoutText?: string;
}

export interface RoundTemplate {
  id: string;
  name: string;
  segments: RoundSegment[];
  restBetweenRoundsSec: number;
  note?: string;
  source?: ContentSource;
  updatedBy?: { via: "app" | "claude"; at: string } | null;
}

export interface RoundSpec {
  title: string;
  cues: string;
  templateId: string;
  combos?: string[];
  /** Tema da biblioteca (P4): peso no sorteio dos combos. */
  themeId?: string;
}

export interface BlockItem {
  exerciseId: string;
  target: string;
  durationSec?: number;
  note?: string;
  withDumbbell?: { exerciseId: string; target: string; note?: string };
}

export interface SessionBlock {
  kind: BlockKind;
  title: string;
  items?: BlockItem[];
  rounds?: RoundSpec[];
  laps?: number;
  restBetweenLapsSec?: number;
  note?: string;
}

export interface ShortVersion {
  ropeRounds: number;
  shadowRoundIndexes: number[];
  keepCircuit: false;
}

export interface SessionEstimates {
  full: { minutes: number; workMinutes: number; shadowRounds: number };
  short: { minutes: number; workMinutes: number; shadowRounds: number };
}

export interface PunchupSessionContent {
  slug: string;
  level: PunchupLevel;
  order: number;
  isTest: boolean;
  title: string;
  theme: string;
  coachNote: string;
  coachNoteBy: { via: "app" | "claude"; createdAt: string } | null;
  edited: { via: "app" | "claude"; at: string } | null;
  blocks: SessionBlock[];
  short: ShortVersion;
  /** Versão curta já montada pelo backend (sem o equipamento aplicado). */
  shortBlocks: SessionBlock[];
  estimates: SessionEstimates;
}

export type GlossaryKind = "punch" | "defense" | "exercise";

export interface GlossaryEntry {
  id: string;
  kind: GlossaryKind;
  name: string;
  token?: string;
  path?: "straight" | "hook" | "uppercut";
  hand?: "lead" | "rear";
  description: string;
  cues: string[];
  commonMistakes?: string[];
  equipment?: "none" | "rope" | "dumbbell";
  videoUrl: string;
  videoSearch: string;
}

export interface ExtraPunch {
  number: number;
  name: string;
  description?: string;
}

export type AchievementCategory = "streak" | "rounds" | "levels" | "gym";

export interface AchievementContent {
  id: string;
  category: AchievementCategory;
  name: string;
  goal: string;
  homage?: string;
}

// ─────────── Biblioteca (P4) ───────────

export type ComboTag = "jab" | "direto" | "cruzado" | "upper" | "corpo" | "defesa" | "angulo" | "volume" | "finta";

interface LibraryItemBase {
  id: string;
  level: PunchupLevel;
  videoUrl: string;
  videoSearch: string;
  /** Desativado pelo treinador: o motor não sorteia. */
  active: boolean;
  custom: boolean;
  /** "treinador": peso maior no sorteio (P5). */
  source?: ContentSource | null;
}

export interface LibraryCombo extends LibraryItemBase {
  combo: string;
  note?: string;
  tags: ComboTag[];
}

export interface FootworkDrill extends LibraryItemBase {
  name: string;
  speech: string;
  description: string;
  cues: string[];
}

export interface DefenseDrill extends LibraryItemBase {
  name: string;
  against: string;
  counter: string;
  description: string;
  tags: ComboTag[];
}

export interface RoundTheme {
  id: string;
  level: PunchupLevel;
  name: string;
  focus: string;
  tags: ComboTag[];
}

export interface PunchupLibrary {
  combos: LibraryCombo[];
  drills: FootworkDrill[];
  defenses: DefenseDrill[];
  themes: RoundTheme[];
}

export interface Cadence {
  minSec: number;
  maxSec: number;
}

export interface PunchupContent {
  sessions: PunchupSessionContent[];
  templates: RoundTemplate[];
  glossary: GlossaryEntry[];
  /** P4. Pode faltar num cache antigo: o motor cai para os combos do round. */
  library?: PunchupLibrary;
  cadence?: Record<PunchupLevel, Cadence>;
  extraPunches: ExtraPunch[];
  achievements: AchievementContent[];
  levels: Array<{ level: PunchupLevel; label: string; xpTarget: number }>;
  xpRules: {
    sessionBase: Record<PunchupLevel, number>;
    perWorkMinute: number;
    shortFactor: number;
    partialFactor: number;
    testBonus: number;
  };
}

export type TrackState = "done" | "next" | "available" | "locked";

export interface TrackSession {
  slug: string;
  order: number;
  isTest: boolean;
  title: string;
  theme: string;
  state: TrackState;
  timesDone: number;
  lastAt: string | null;
}

export interface AchievementProgress extends AchievementContent {
  unlockedAt: string | null;
  current: number;
  target: number;
}

export interface PunchupSettings {
  voice: boolean;
  voiceEverySec: 10 | 7 | 4;
  bellVolume: number;
  /** Velocidade da fala das chamadas (0,7–1,6; padrão 1,1). */
  voiceRate?: number;
  stance: PunchupStance;
  equipment: PunchupEquipment[];
  weeklyBoxingTarget: number;
  onboardingDone: boolean;
  heavyLegWorkoutIds: string[];
  /** Cadência escolhida (P4); null nos dois = a do nível. */
  cadenceMinSec?: number | null;
  cadenceMaxSec?: number | null;
}

export interface PunchupNext {
  slug: string;
  title: string;
  theme: string;
  isTest: boolean;
  order: number;
  coachNote: string;
  estimates: SessionEstimates;
}

export interface BoxingWeekDay {
  day: string;
  sources: Array<"gym" | "punchup">;
}

export interface PunchupProgress {
  level: PunchupLevel;
  levelLabel: string;
  levelStartedAt: string;
  startedAt: string;
  totalXp: number;
  levelXp: number;
  levelXpTarget: number;
  testUnlocked: boolean;
  testMissing: string[];
  testsPassed: PunchupLevel[];
  trackFree: boolean;
  next: PunchupNext | null;
  levelSessionCount: number;
  levelSessionsDone: number;
  track: Array<{
    level: PunchupLevel;
    label: string;
    state: "done" | "current" | "locked";
    sessions: TrackSession[];
  }>;
  achievements: AchievementProgress[];
  lastAchievement: AchievementProgress | null;
  week: { boxingDays: number; target: number; days: BoxingWeekDay[] };
  settings: PunchupSettings;
}

export interface PunchupWarning {
  code: "boxing_days_over_4" | "heavy_legs_tomorrow" | "punchup_twice_today";
  message: string;
}

export interface PunchupPrecheck {
  slug: string;
  short: boolean;
  warnings: PunchupWarning[];
  suggestShort: boolean;
}

export interface SessionChoice {
  slug: string;
  short?: boolean;
  equipment?: PunchupEquipment[];
  date?: string;
  startedAt?: string;
}

export interface PunchupPain {
  outcome: "stopped" | "discomfort";
  at?: string;
  note?: string;
}

export interface CompletePunchupPayload extends SessionChoice {
  completedAt?: string;
  workSec: number;
  durationSec: number;
  shadowRoundsDone: number;
  completedAll: boolean;
  breath: number;
  technique: number;
  effort: number;
  note?: string;
  pain?: PunchupPain;
  /** Rounds pulados (corda ou shadow); o Coach e o treinador veem o padrão. */
  skippedRounds?: PunchupSkippedRound[];
  /** Encerrou antes do fim: só aí a base cai para o fator de parcial. */
  endedEarly?: boolean;
}

export interface PunchupSkippedRound {
  blockIndex: number;
  kind: "rope" | "shadow";
  /** Índice do round no bloco, a partir de 0. */
  round: number;
  title?: string;
}

export interface PunchupXp {
  base: number;
  work: number;
  bonus: number;
  total: number;
}

export interface PunchupCompletion {
  xp: PunchupXp;
  testPassed: boolean | null;
  levelUp: { from: PunchupLevel; to: PunchupLevel | null } | null;
  newAchievements: AchievementContent[];
  progress: PunchupProgress;
  boxingDay: true;
}

export type GymBoxingKind = "technique" | "pads" | "bag" | "sparring" | "conditioning";
export type GymProgress = "yes" | "some" | "no";

export interface GymBoxingPayload {
  date?: string;
  durationMin?: number;
  activities?: GymBoxingKind[];
  moreIntense?: boolean;
  progress?: GymProgress | null;
  notes?: string;
}

export interface GymBoxingResult {
  xp: number;
  newAchievements: AchievementContent[];
  progress: PunchupProgress;
}

export interface RoundTemplateInput {
  name: string;
  segments: RoundSegment[];
  restBetweenRoundsSec: number;
  note?: string;
}

export interface PunchupHistory {
  sessions: Array<{
    clientId: string;
    day: string;
    slug: string;
    title: string;
    level: PunchupLevel;
    isTest: boolean;
    status: "in_progress" | "completed";
    short: boolean;
    workMinutes: number;
    durationMinutes: number;
    shadowRounds: string;
    xp: number;
    testPassed: boolean | null;
    pain?: PunchupPain | null;
  }>;
  boxingDays: Array<{ _id: string; day: string; sources: string[]; gymXp: number }>;
}
