import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';
import type { PunchupLevel } from './content';

/**
 * Modelos do PunchUp (fase P1). O conteúdo base (sessões, modelos de round,
 * glossário, conquistas) fica no código, em content/: versionado e testado.
 * No banco fica só o que é do usuário: progresso, configurações, sessões
 * feitas e os ajustes do treinador (via MCP) por cima do conteúdo base.
 */

export const PUNCHUP_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export const PUNCHUP_STANCES = ['orthodox', 'southpaw'] as const;
export type PunchupStance = (typeof PUNCHUP_STANCES)[number];
export const PUNCHUP_EQUIPMENT = ['rope', 'dumbbell'] as const;
export const VOICE_EVERY_SEC = [10, 7, 4] as const;

/** Quem fez a última alteração (o treinador edita pelo Claude). */
@Schema({ _id: false })
export class PunchupEditor {
  @Prop({ required: true, enum: ['app', 'claude'] })
  via: 'app' | 'claude';

  @Prop({ required: true })
  at: Date;
}
export const PunchupEditorSchema = SchemaFactory.createForClass(PunchupEditor);

@Schema({ _id: false })
export class PunchupSettings {
  /** Voz dos combos (speechSynthesis); o chip visual aparece sempre. */
  @Prop({ default: true })
  voice: boolean;

  /** Frequência da voz da P1 (a cada N s). Desde a P4 o motor usa a cadência (abaixo); mantido para apps antigos. */
  @Prop({ type: Number, enum: VOICE_EVERY_SEC, default: 7 })
  voiceEverySec: number;

  /**
   * Cadência das chamadas escolhida pelo usuário (P4): intervalo sorteado
   * entre min e max segundos. null = a do nível (do treinador ou o padrão).
   */
  @Prop({ type: Number, min: 2, max: 8, default: null })
  cadenceMinSec: number | null;

  @Prop({ type: Number, min: 2, max: 8, default: null })
  cadenceMaxSec: number | null;

  /**
   * Velocidade da fala das chamadas (rate do speechSynthesis). Escolhida pelo
   * usuário nas configurações; 1,1 = normal (antes do ajuste era 1,35).
   */
  @Prop({ type: Number, min: 0.7, max: 1.6, default: 1.1 })
  voiceRate: number;

  /** Volume do sino, 0–1. */
  @Prop({ min: 0, max: 1, default: 0.8 })
  bellVolume: number;

  @Prop({ type: String, enum: PUNCHUP_STANCES, default: 'orthodox' })
  stance: PunchupStance;

  /** Equipamento padrão (o "Antes do treino" pode mudar na hora). [] = nada. */
  @Prop({ type: [String], enum: PUNCHUP_EQUIPMENT, default: ['rope'] })
  equipment: string[];

  /** Meta de dias de boxe por semana (academia + PunchUp), separada da meta de força. */
  @Prop({ min: 1, max: 7, default: 3 })
  weeklyBoxingTarget: number;

  @Prop({ default: false })
  onboardingDone: boolean;

  /**
   * Treinos de "perna pesada" para o aviso de véspera. Vazio = automático:
   * treinos com exercício principal de perna ou glúteo.
   */
  @Prop({ type: [Types.ObjectId], ref: 'Workout', default: [] })
  heavyLegWorkoutIds: Types.ObjectId[];
}
export const PunchupSettingsSchema = SchemaFactory.createForClass(PunchupSettings);

/** Golpe além do 6: definido pelo treinador (MCP). */
@Schema({ _id: false })
export class PunchupExtraPunch {
  @Prop({ required: true, min: 7, max: 20 })
  number: number;

  @Prop({ required: true, trim: true, maxlength: 40 })
  name: string;

  @Prop({ trim: true, maxlength: 300 })
  description?: string;
}
export const PunchupExtraPunchSchema = SchemaFactory.createForClass(PunchupExtraPunch);

@Schema({ _id: false })
export class PunchupUnlocked {
  @Prop({ required: true })
  id: string;

  @Prop({ required: true })
  unlockedAt: Date;
}
export const PunchupUnlockedSchema = SchemaFactory.createForClass(PunchupUnlocked);

/**
 * PunchupProgress: um por usuário, criado no primeiro acesso ao Hub. O XP
 * não é guardado: sai das sessões e dos dias de boxe desde `startedAt`
 * (apagar um registro corrige o XP sozinho).
 */
@Schema({ collection: 'punchup_progress', timestamps: true })
export class PunchupProgress {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User', unique: true })
  userId: Types.ObjectId;

  @Prop({ required: true, type: String, enum: PUNCHUP_LEVELS, default: 'beginner' })
  level: PunchupLevel;

  /** Começo do nível atual (o XP do nível conta daqui). */
  @Prop({ required: true })
  levelStartedAt: Date;

  /** Desde quando sessões e boxe na academia contam XP e conquistas (início do dia, SP). */
  @Prop({ required: true })
  startedAt: Date;

  /** Níveis cuja prova foi aprovada. */
  @Prop({ type: [String], enum: PUNCHUP_LEVELS, default: [] })
  testsPassed: PunchupLevel[];

  @Prop({ type: [PunchupUnlockedSchema], default: [] })
  achievements: PunchupUnlocked[];

  @Prop({ type: PunchupSettingsSchema, default: () => ({}) })
  settings: PunchupSettings;

  /** Links do YouTube do glossário (id do item → URL). Só youtube.com e youtu.be. */
  @Prop({ type: MongooseSchema.Types.Map, of: String, default: {} })
  videos: Map<string, string>;

  /** Cadência por nível definida pelo treinador (MCP, P4); sem valor, vale o padrão do conteúdo. */
  @Prop({ type: Object, default: {} })
  cadenceByLevel: Partial<Record<PunchupLevel, { minSec: number; maxSec: number }>>;

  @Prop({ type: [PunchupExtraPunchSchema], default: [] })
  extraPunches: PunchupExtraPunch[];
}
export type PunchupProgressDocument = PunchupProgress & Document;
export const PunchupProgressSchema = SchemaFactory.createForClass(PunchupProgress);

// ─────────── Sessão feita ───────────

@Schema({ _id: false })
export class PunchupFeedback {
  @Prop({ required: true })
  completedAll: boolean;

  @Prop({ required: true, min: 0, max: 10 })
  breath: number;

  @Prop({ required: true, min: 0, max: 10 })
  technique: number;

  @Prop({ required: true, min: 0, max: 10 })
  effort: number;

  @Prop({ trim: true, maxlength: 1000 })
  note?: string;
}
export const PunchupFeedbackSchema = SchemaFactory.createForClass(PunchupFeedback);

@Schema({ _id: false })
export class PunchupPain {
  @Prop({ required: true })
  at: Date;

  /** "Encerrar treino" ou "Foi só desconforto" (segue o treino). */
  @Prop({ required: true, enum: ['stopped', 'discomfort'] })
  outcome: 'stopped' | 'discomfort';

  @Prop({ trim: true, maxlength: 300 })
  note?: string;
}
export const PunchupPainSchema = SchemaFactory.createForClass(PunchupPain);

/** Round pulado no treino. */
@Schema({ _id: false })
export class PunchupSkippedRound {
  @Prop({ required: true, min: 0 })
  blockIndex: number;

  @Prop({ required: true, enum: ['rope', 'shadow'] })
  kind: 'rope' | 'shadow';

  /** Índice do round no bloco, a partir de 0. */
  @Prop({ required: true, min: 0 })
  round: number;

  @Prop({ trim: true, maxlength: 80 })
  title?: string;
}
export const PunchupSkippedRoundSchema = SchemaFactory.createForClass(PunchupSkippedRound);

@Schema({ _id: false })
export class PunchupXp {
  @Prop({ required: true })
  base: number;

  @Prop({ required: true })
  work: number;

  @Prop({ required: true })
  bonus: number;

  @Prop({ required: true })
  total: number;
}
export const PunchupXpSchema = SchemaFactory.createForClass(PunchupXp);

/**
 * PunchupSession: uma sessão do PunchUp feita (ou em andamento). Chave do
 * cliente (clientId) para a fila offline: início e conclusão são idempotentes.
 */
@Schema({ collection: 'punchup_sessions', timestamps: true })
export class PunchupSession {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  @Prop({ required: true, maxlength: 80 })
  clientId: string;

  /** Sessão do conteúdo (ex.: "int-1"). */
  @Prop({ required: true })
  slug: string;

  @Prop({ required: true, type: String, enum: PUNCHUP_LEVELS })
  level: PunchupLevel;

  @Prop({ default: false })
  isTest: boolean;

  @Prop({ required: true })
  title: string;

  /** Início do dia em SP. */
  @Prop({ required: true })
  date: Date;

  @Prop({ required: true })
  startedAt: Date;

  @Prop({ type: Date, default: null })
  completedAt: Date | null;

  @Prop({ required: true, enum: ['in_progress', 'completed'], default: 'in_progress' })
  status: 'in_progress' | 'completed';

  @Prop({ default: false })
  short: boolean;

  @Prop({ type: [String], enum: PUNCHUP_EQUIPMENT, default: [] })
  equipment: string[];

  /** Medido pelo motor do round. */
  @Prop({ default: 0, min: 0 })
  workSec: number;

  @Prop({ default: 0, min: 0 })
  durationSec: number;

  /** Rounds de shadow concluídos / planejados. */
  @Prop({ default: 0, min: 0 })
  shadowRoundsDone: number;

  @Prop({ default: 0, min: 0 })
  shadowRoundsPlanned: number;

  @Prop({ type: PunchupPainSchema, default: null })
  pain: PunchupPain | null;

  /** Rounds pulados (pular round/bloco no app). */
  @Prop({ type: [PunchupSkippedRoundSchema], default: [] })
  skippedRounds: PunchupSkippedRound[];

  /** Conta como feita na trilha (null: sessão antiga, vale o "completei todos"). */
  @Prop({ type: Boolean, default: null })
  trackDone: boolean | null;

  /** Encerrou antes do fim (null: app antigo, não informado). */
  @Prop({ type: Boolean, default: null })
  endedEarly: boolean | null;

  @Prop({ type: PunchupFeedbackSchema, default: null })
  feedback: PunchupFeedback | null;

  @Prop({ type: PunchupXpSchema, default: null })
  xp: PunchupXp | null;

  /** Só na prova: aprovada? */
  @Prop({ type: Boolean, default: null })
  testPassed: boolean | null;

  /** Resultado guardado para a resposta idempotente. */
  @Prop({ type: Object, default: null })
  levelUp: { from: PunchupLevel; to: PunchupLevel | null } | null;

  @Prop({ type: [String], default: [] })
  newAchievements: string[];
}
export type PunchupSessionDocument = PunchupSession & Document;
export const PunchupSessionSchema = SchemaFactory.createForClass(PunchupSession);
PunchupSessionSchema.index({ userId: 1, clientId: 1 }, { unique: true });
PunchupSessionSchema.index({ userId: 1, date: -1 });

// ─────────── Ajustes do treinador por cima do conteúdo base ───────────

/** Modelo de round do usuário: novo ou substituindo um do conteúdo base (mesmo id). */
@Schema({ collection: 'punchup_round_templates', timestamps: true })
export class PunchupRoundTemplate {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  @Prop({ required: true, maxlength: 40 })
  templateId: string;

  @Prop({ required: true, trim: true, maxlength: 60 })
  name: string;

  @Prop({ type: [Object], required: true })
  segments: Array<{ type: string; durationSec: number; intensity: number; combos?: string[] }>;

  @Prop({ required: true, min: 0, max: 600 })
  restBetweenRoundsSec: number;

  @Prop({ trim: true, maxlength: 300 })
  note?: string;

  @Prop({ type: PunchupEditorSchema, required: true })
  updatedBy: PunchupEditor;
}
export type PunchupRoundTemplateDocument = PunchupRoundTemplate & Document;
export const PunchupRoundTemplateSchema = SchemaFactory.createForClass(PunchupRoundTemplate);
PunchupRoundTemplateSchema.index({ userId: 1, templateId: 1 }, { unique: true });

/** Nota do treinador (via Claude) em uma sessão. */
@Schema({ _id: false })
export class PunchupCoachNote {
  @Prop({ required: true, trim: true, maxlength: 1000 })
  text: string;

  @Prop({ required: true, default: 'coach' })
  author: 'coach';

  @Prop({ required: true, enum: ['app', 'claude'], default: 'claude' })
  via: 'app' | 'claude';

  @Prop({ required: true })
  createdAt: Date;
}
export const PunchupCoachNoteSchema = SchemaFactory.createForClass(PunchupCoachNote);

/** Sessão ajustada pelo treinador: só os campos presentes substituem os do conteúdo base. */
@Schema({ collection: 'punchup_session_overrides', timestamps: true })
export class PunchupSessionOverride {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  @Prop({ required: true })
  slug: string;

  @Prop({ trim: true, maxlength: 80 })
  title?: string;

  @Prop({ trim: true, maxlength: 160 })
  theme?: string;

  @Prop({ type: [Object], default: undefined })
  blocks?: unknown[];

  @Prop({ type: Object, default: undefined })
  short?: { ropeRounds: number; shadowRoundIndexes: number[]; keepCircuit: false };

  @Prop({ type: PunchupCoachNoteSchema, default: undefined })
  coachNote?: PunchupCoachNote;

  @Prop({ type: PunchupEditorSchema, required: true })
  updatedBy: PunchupEditor;
}
export type PunchupSessionOverrideDocument = PunchupSessionOverride & Document;
export const PunchupSessionOverrideSchema = SchemaFactory.createForClass(PunchupSessionOverride);
PunchupSessionOverrideSchema.index({ userId: 1, slug: 1 }, { unique: true });

export const PUNCHUP_LIBRARY_KINDS = ['combo', 'drill', 'defense'] as const;
export type PunchupLibraryKind = (typeof PUNCHUP_LIBRARY_KINDS)[number];

/**
 * Item da biblioteca ajustado pelo treinador (P4): edição de um item base
 * (só os campos presentes em data substituem), item novo (custom) ou item
 * desativado (active false; o motor não sorteia).
 */
@Schema({ collection: 'punchup_library_overrides', timestamps: true })
export class PunchupLibraryOverride {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  @Prop({ required: true, type: String, enum: PUNCHUP_LIBRARY_KINDS })
  kind: PunchupLibraryKind;

  @Prop({ required: true })
  itemId: string;

  @Prop({ type: Object, default: {} })
  data: Record<string, unknown>;

  @Prop({ default: true })
  active: boolean;

  /** Criado pelo treinador (não existe no conteúdo base). */
  @Prop({ default: false })
  custom: boolean;

  @Prop({ type: PunchupEditorSchema, required: true })
  updatedBy: PunchupEditor;
}
export type PunchupLibraryOverrideDocument = PunchupLibraryOverride & Document;
export const PunchupLibraryOverrideSchema = SchemaFactory.createForClass(PunchupLibraryOverride);
PunchupLibraryOverrideSchema.index({ userId: 1, kind: 1, itemId: 1 }, { unique: true });
