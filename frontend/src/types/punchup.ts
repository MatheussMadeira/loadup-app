/**
 * PunchUp (módulo de boxe). Espelha as respostas de /punchup (backend
 * src/punchup): conteúdo para treinar offline, progresso e sessões.
 */

export type PunchupLevel = "beginner" | "intermediate" | "advanced";
export type PunchupEquipment = "rope" | "dumbbell";
export type PunchupStance = "orthodox" | "southpaw";
export type SegmentType = "free" | "combo" | "burst" | "rest";
export type BlockKind = "warmup" | "rope" | "shadow" | "circuit" | "cooldown";

export interface RoundSegment {
  type: SegmentType;
  durationSec: number;
  intensity: 1 | 2 | 3;
  combos?: string[];
}

export interface RoundTemplate {
  id: string;
  name: string;
  segments: RoundSegment[];
  restBetweenRoundsSec: number;
  note?: string;
  updatedBy?: { via: "app" | "claude"; at: string } | null;
}

export interface RoundSpec {
  title: string;
  cues: string;
  templateId: string;
  combos?: string[];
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

export interface PunchupContent {
  sessions: PunchupSessionContent[];
  templates: RoundTemplate[];
  glossary: GlossaryEntry[];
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
  stance: PunchupStance;
  equipment: PunchupEquipment[];
  weeklyBoxingTarget: number;
  onboardingDone: boolean;
  heavyLegWorkoutIds: string[];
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
