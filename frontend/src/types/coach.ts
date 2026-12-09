/** Coach com IA (fase 4): formatos de /ai. */

export interface CoachStatus {
  configured: boolean;
  provider: string;
  model: string;
  dailyLimit: number;
  usedToday: number;
  remaining: number;
}

export type ProposalStatus = "pending" | "applying" | "applied" | "kept" | "failed";

export interface CoachProposal {
  /** Id da mensagem do Coach que carrega a proposta. */
  id: string;
  kind: "replace_exercise";
  workoutId: string;
  exerciseId: string;
  newExercise: string;
  before: string;
  after: string;
  status: ProposalStatus;
}

export interface CoachMessage {
  _id: string;
  role: "user" | "assistant";
  content: string;
  tools: string[];
  proposal: CoachProposal | null;
  createdAt?: string;
}

export type CoachEvent =
  | { type: "meta"; usedToday: number; dailyLimit: number }
  | { type: "tool"; name: string; label: string }
  | { type: "delta"; text: string }
  | { type: "proposal"; proposal: CoachProposal }
  | { type: "done"; messageId: string }
  | { type: "error"; code: "rate_limited" | "provider_error"; message: string };

export interface CoachChatInput {
  message: string;
  workoutId?: string;
  exerciseName?: string;
}
