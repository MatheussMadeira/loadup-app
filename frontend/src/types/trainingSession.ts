import { SeriesType } from "./trainingSheet";
import { PlateauAlert } from "./plateau";

export type SessionStatus = "partial" | "active" | "completed" | "skipped";

export type RepRangeAlertType = "exceeded" | "below_min";

export interface RepRangeAlert {
  alertType: RepRangeAlertType;
  exerciseName: string;
  repsMin: number;
  repsMax: number;
  /** A mesma informação guardada no sino; marcada como lida depois de mostrada. */
  notificationId?: string;
}

export interface LoggedSet {
  _id: string;
  exerciseName: string;
  seriesType: SeriesType;
  seriesOrder: number;
  /** Ausentes numa série só de tempo ou distância. */
  weight?: number;
  repsCompleted?: number;
  restTime: number;
  durationSec?: number;
  distanceM?: number;
  rirActual?: number;
  /** Id gerado no aparelho (fila offline); o backend usa para deduplicar. */
  clientId?: string;
}

/** Notas de 0 a 10 dadas ao concluir (modo programa). */
export interface SessionRatings {
  effort?: number;
  sleep?: number;
  boxing?: number;
}

/** Onde o treino caiu no ciclo do programa. */
export interface SessionProgramContext {
  cycle: number;
  week: number;
  rirMin: number | null;
  rirMax: number | null;
  volumeMultiplier: number;
  deload: boolean;
}

export interface TrainingSession {
  _id: string;
  userId: string;
  date: string;
  dayOfWeek: string;
  status: SessionStatus;
  records: LoggedSet[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  startedAt?: string;
  activeSeconds: number;
  lastResumedAt?: string | null;
  /** Modo programa: o treino da sessão (null = ficha semanal). */
  workoutId?: string | null;
  workoutName?: string;
  program?: SessionProgramContext;
  ratings?: SessionRatings;
}

export interface AddRecordPayload {
  exerciseName: string;
  seriesType: SeriesType;
  seriesOrder: number;
  /** Série por tempo/distância: só durationSec/distanceM (carga opcional). */
  weight?: number;
  repsCompleted?: number;
  durationSec?: number;
  distanceM?: number;
  restTime: number;
  /** Reps na reserva informadas (seletor de RIR da Execução). */
  rirActual?: number;
  clientId?: string;
}

export interface AddRecordResponse {
  session: TrainingSession;
  repRangeAlert: RepRangeAlert | null;
  plateauAlert: PlateauAlert | null;
  /** true quando o clientId já tinha sido gravado (reenvio da fila). */
  duplicate?: boolean;
}

export interface CompleteSessionResponse {
  session: TrainingSession;
  repRangeAlerts: RepRangeAlert[];
}

export interface UpdateRecordPayload {
  exerciseName?: string;
  seriesType?: SeriesType;
  seriesOrder?: number;
  weight?: number;
  repsCompleted?: number;
  restTime?: number;
  /** Só numa série que já é por tempo / por distância. */
  durationSec?: number;
  distanceM?: number;
}

export interface CompleteSessionPayload {
  status: "completed" | "skipped";
  /** Hora da conclusão no aparelho (ISO); usada quando ela sai da fila offline. */
  completedAt?: string;
  /** Modo programa: esforço, sono e boxe (0–10). */
  ratings?: SessionRatings;
}
