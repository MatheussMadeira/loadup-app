import { SeriesType } from "./trainingSheet";
import { PlateauAlert } from "./plateau";

export type SessionStatus = "partial" | "active" | "completed" | "skipped";

export type RepRangeAlertType = "exceeded" | "below_min";

export interface RepRangeAlert {
  alertType: RepRangeAlertType;
  exerciseName: string;
  repsMin: number;
  repsMax: number;
}

export interface LoggedSet {
  _id: string;
  exerciseName: string;
  seriesType: SeriesType;
  seriesOrder: number;
  weight: number;
  repsCompleted: number;
  restTime: number;
  /** Id gerado no aparelho (fila offline); o backend usa para deduplicar. */
  clientId?: string;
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
}

export interface AddRecordPayload {
  exerciseName: string;
  seriesType: SeriesType;
  seriesOrder: number;
  weight: number;
  repsCompleted: number;
  restTime: number;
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
}

export interface CompleteSessionPayload {
  status: "completed" | "skipped";
  /** Hora da conclusão no aparelho (ISO); usada quando ela sai da fila offline. */
  completedAt?: string;
}
