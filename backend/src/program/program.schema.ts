import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ProgramDocument = Program & Document;

/** Semana do ciclo: RIR alvo e multiplicador de volume (0,6 = deload). */
@Schema({ _id: false })
export class ProgramWeek {
  @Prop({ required: true, min: 1, max: 12 })
  week: number;

  @Prop({ type: Number, min: 0, max: 10, default: null })
  rirMin: number | null;

  @Prop({ type: Number, min: 0, max: 10, default: null })
  rirMax: number | null;

  @Prop({ required: true, min: 0.1, max: 2 })
  volumeMultiplier: number;
}
export const ProgramWeekSchema = SchemaFactory.createForClass(ProgramWeek);

/** Intervalo mínimo entre dois treinos (ex.: 48 h entre A e C). */
@Schema({ _id: false })
export class ProgramRestRule {
  @Prop({ type: [Types.ObjectId], ref: 'Workout', required: true })
  workoutIds: Types.ObjectId[];

  @Prop({ required: true, min: 1, max: 168 })
  minHours: number;
}
export const ProgramRestRuleSchema = SchemaFactory.createForClass(ProgramRestRule);

/**
 * Modo programa (fase 2), opt-in: um por usuário. Sem Program ativo, o
 * usuário segue na ficha semanal exatamente como antes.
 */
@Schema({ collection: 'programs', timestamps: true })
export class Program {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User', unique: true })
  userId: Types.ObjectId;

  @Prop({ default: true })
  active: boolean;

  @Prop({ trim: true, maxlength: 60, default: 'Programa' })
  name: string;

  /** Início da semana 1 do ciclo 1 (início do dia em SP). */
  @Prop({ required: true })
  startDate: Date;

  @Prop({ required: true, min: 1, max: 12, default: 4 })
  cycleWeeks: number;

  @Prop({ type: [ProgramWeekSchema], default: [] })
  weeks: ProgramWeek[];

  /** Fila de treinos, na ordem (quantos o usuário quiser). */
  @Prop({ type: [Types.ObjectId], ref: 'Workout', default: [] })
  rotation: Types.ObjectId[];

  /** Treinos opcionais: podem ser escolhidos, nunca entram na fila. */
  @Prop({ type: [Types.ObjectId], ref: 'Workout', default: [] })
  optional: Types.ObjectId[];

  /** Regras de descanso entre pares (ou grupos) de treinos; vazio = nenhuma. */
  @Prop({ type: [ProgramRestRuleSchema], default: [] })
  restRules: ProgramRestRule[];

  /** Meta de treinos por semana (seg–dom). Sem o campo (dados antigos), vale 3. */
  @Prop({ min: 1, max: 14 })
  weeklySessionTarget?: number;
}

export const DEFAULT_WEEKLY_SESSION_TARGET = 3;

export const ProgramSchema = SchemaFactory.createForClass(Program);
