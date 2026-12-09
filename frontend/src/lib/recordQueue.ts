"use client";

import { get, set } from "idb-keyval";

import { programService } from "@/services/programService";
import { punchupService } from "@/services/punchupService";
import { sessionService } from "@/services/sessionService";
import {
  Activity,
  AddRecordPayload,
  AddRecordResponse,
  CompleteSessionPayload,
  CompleteSessionResponse,
  SessionProgramContext,
  SessionRatings,
  StartProgramSessionResponse,
  TrainingSession,
  UpdateRecordPayload,
} from "@/types";
import type {
  CompletePunchupPayload,
  GymBoxingPayload,
  PunchupPain,
  SessionChoice,
} from "@/types/punchup";

import {
  isLocalSessionId,
  OrphanedSessionError,
  resolveLocalSessionId,
  saveSessionIdMapping,
  SessionStartPendingError,
} from "./localSession";
import { createOfflineQueue, QueuedRecord } from "./offlineQueue";

const QUEUE_KEY = "loadup-offline-records";
const REJECTED_KEY = "loadup-rejected-records";

/** Início de sessão do programa guardado no aparelho (sessionId = id local). */
export interface StartQueuePayload {
  workoutId: string;
  workoutName: string;
  /** Dia do início no aparelho (YYYY-MM-DD): o backend aceita até 3 dias atrás. */
  date: string;
  /** Contexto do ciclo do /program/next em cache, para a tela offline. */
  program?: SessionProgramContext;
}

/** Edição de uma série, que é achada no servidor pelo clientId dela. */
export interface UpdateQueuePayload {
  recordClientId: string;
  changes: UpdateRecordPayload;
}

export interface ActivityQueuePayload {
  type: "boxing";
  date: string;
}

/**
 * PunchUp: início, dor e conclusão da sessão (sessionClientId = clientId da
 * sessão no backend) e o boxe na academia. Vão na ordem em que entraram.
 */
export type PunchupQueuePayload =
  | { op: "start"; sessionClientId: string; choice: SessionChoice }
  | { op: "pain"; sessionClientId: string; pain: PunchupPain }
  | { op: "complete"; sessionClientId: string; payload: CompletePunchupPayload }
  | { op: "gym"; payload: GymBoxingPayload };

export type QueuedPunchup = QueuedRecord<PunchupQueuePayload>;
export const isPunchupItem = (item: QueuedItem): item is QueuedPunchup => item.kind === "punchup";

/** Ids dos itens do PunchUp na fila (o da sessão vai no payload). */
export const punchupQueueId = (op: "start" | "pain" | "complete", sessionClientId: string) =>
  `pu-${op}-${sessionClientId}`;

/** Notas do check-in na tela de concluído (PATCH /:sessionId/ratings). */
export type RatingsQueuePayload = SessionRatings;

export type QueuePayload =
  | RatingsQueuePayload
  | AddRecordPayload
  | CompleteSessionPayload
  | StartQueuePayload
  | ActivityQueuePayload
  | UpdateQueuePayload
  | PunchupQueuePayload;
export type QueueResponse =
  | AddRecordResponse
  | CompleteSessionResponse
  | StartProgramSessionResponse
  | Activity
  | TrainingSession
  | unknown;
export type QueuedItem = QueuedRecord<QueuePayload>;
export type QueuedSet = QueuedRecord<AddRecordPayload>;
export type QueuedStart = QueuedRecord<StartQueuePayload>;

export const isRecordItem = (item: QueuedItem): item is QueuedSet =>
  item.kind === "record" || item.kind === undefined;

export const isStartItem = (item: QueuedItem): item is QueuedStart => item.kind === "start";

export type QueuedUpdate = QueuedRecord<UpdateQueuePayload>;
export const isUpdateItem = (item: QueuedItem): item is QueuedUpdate => item.kind === "update";

/**
 * Id do item de edição na fila: um por série (o clientId dela). A edição
 * seguinte da mesma série substitui a anterior.
 */
export function updateClientId(recordClientId: string): string {
  return `edit-${recordClientId}`;
}

/**
 * Sessão de destino de uma série/conclusão. Id local: usa o mapa gravado
 * quando o início foi aceito; se o início ainda está na fila, espera; se não
 * está mais (recusado), o item não tem para onde ir.
 */
async function targetSessionId(item: QueuedItem): Promise<string> {
  if (!isLocalSessionId(item.sessionId)) return item.sessionId;
  const real = await resolveLocalSessionId(item.sessionId);
  if (real) return real;
  const items = (await get<QueuedItem[]>(QUEUE_KEY)) ?? [];
  if (items.some((i) => isStartItem(i) && i.sessionId === item.sessionId)) {
    throw new SessionStartPendingError();
  }
  throw new OrphanedSessionError();
}

/** Série que o servidor recusou de vez. Bloqueia a conclusão da sessão. */
export interface RejectedRecord {
  clientId: string;
  sessionId: string;
  userId: string;
  exerciseName: string;
  seriesOrder: number;
  message: string;
  at: number;
}

export async function getRejected(userId: string, sessionId: string): Promise<RejectedRecord[]> {
  const all = (await get<RejectedRecord[]>(REJECTED_KEY)) ?? [];
  return all.filter((r) => r.userId === userId && r.sessionId === sessionId);
}

/** O usuário viu as séries recusadas e decidiu concluir assim mesmo. */
export async function clearRejected(userId: string, sessionId: string): Promise<void> {
  const all = (await get<RejectedRecord[]>(REJECTED_KEY)) ?? [];
  await set(
    REJECTED_KEY,
    all.filter((r) => !(r.userId === userId && r.sessionId === sessionId)),
  );
}

/** A mesma série (exercício + ordem) foi refeita e aceita: some o bloqueio. */
async function clearRejectedSlot(item: QueuedSet): Promise<void> {
  const all = (await get<RejectedRecord[]>(REJECTED_KEY)) ?? [];
  const keep = all.filter(
    (r) =>
      !(
        r.userId === item.userId &&
        r.sessionId === item.sessionId &&
        r.exerciseName === item.payload.exerciseName &&
        r.seriesOrder === item.payload.seriesOrder
      ),
  );
  if (keep.length !== all.length) await set(REJECTED_KEY, keep);
}

async function addRejected(entry: RejectedRecord): Promise<void> {
  const all = (await get<RejectedRecord[]>(REJECTED_KEY)) ?? [];
  // Guarda só as últimas 50 para o storage não crescer sem limite.
  await set(REJECTED_KEY, [...all, entry].slice(-50));
}

/** A conclusão na fila não foi enviada porque há série recusada na sessão. */
export class SessionHasRejectedRecordsError extends Error {
  readonly status = 409;
  constructor(readonly rejected: RejectedRecord[]) {
    super(
      rejected.length === 1
        ? "1 série deste treino foi recusada pelo servidor."
        : `${rejected.length} séries deste treino foram recusadas pelo servidor.`,
    );
    this.name = "SessionHasRejectedRecordsError";
  }
}

export type QueueEvent =
  | { type: "sent"; item: QueuedItem; result: QueueResponse }
  | { type: "dropped"; item: QueuedItem; error: unknown };

const eventListeners = new Set<(event: QueueEvent) => void>();

/** Avisos de envio/recusa, inclusive dos envios em segundo plano. */
export function onQueueEvent(listener: (event: QueueEvent) => void): () => void {
  eventListeners.add(listener);
  return () => eventListeners.delete(listener);
}

const emit = (event: QueueEvent) => eventListeners.forEach((l) => l(event));

/**
 * Fila do app em IndexedDB: séries e conclusões de treino, nessa ordem por
 * sessão. Sobrevive a fechar a aba, perder a sessão e logout: os itens levam o
 * userId e só são enviados quando esse usuário estiver logado.
 */
export const recordQueue = createOfflineQueue<QueuePayload, QueueResponse>({
  storage: {
    read: async () => (await get<QueuedItem[]>(QUEUE_KEY)) ?? [],
    write: (items) => set(QUEUE_KEY, items),
  },
  send: async (item) => {
    if (item.kind === "start") {
      const payload = item.payload as StartQueuePayload;
      return programService.startSession({
        workoutId: payload.workoutId,
        clientId: item.clientId,
        date: payload.date,
      });
    }
    if (item.kind === "activity") {
      const payload = item.payload as ActivityQueuePayload;
      return programService.logActivity({ type: payload.type, date: payload.date });
    }
    if (item.kind === "punchup") return sendPunchup(item.payload as PunchupQueuePayload);
    const sessionId = await targetSessionId(item);
    if (item.kind === "complete") {
      const rejected = await getRejected(item.userId, item.sessionId);
      if (rejected.length) throw new SessionHasRejectedRecordsError(rejected);
      return sessionService.completeSession(sessionId, item.payload as CompleteSessionPayload);
    }
    if (item.kind === "ratings") {
      return programService.rateSession(sessionId, item.payload as RatingsQueuePayload);
    }
    if (item.kind === "update") {
      const { recordClientId, changes } = item.payload as UpdateQueuePayload;
      return sessionService.updateRecordByClientId(sessionId, recordClientId, changes);
    }
    return sessionService.addRecord(sessionId, {
      ...(item.payload as AddRecordPayload),
      clientId: item.clientId,
    });
  },
  onSent: async (item, result) => {
    if (isStartItem(item)) {
      const realId = (result as StartProgramSessionResponse).session._id;
      await saveSessionIdMapping(item.sessionId, realId);
      await recordQueue.rewriteSession(item.sessionId, realId);
    }
    if (isRecordItem(item)) await clearRejectedSlot(item);
    emit({ type: "sent", item, result });
  },
  onDropped: async (item, error) => {
    // Início recusado: as séries dessa sessão saem junto, com um aviso só.
    if (error instanceof OrphanedSessionError) return;
    if (isStartItem(item)) await recordQueue.removeSession(item.sessionId);
    if (isRecordItem(item)) await recordRejection(item, error);
    emit({ type: "dropped", item, error });
  },
});

function sendPunchup(payload: PunchupQueuePayload): Promise<unknown> {
  switch (payload.op) {
    case "start":
      return punchupService.startSession(payload.sessionClientId, payload.choice);
    case "pain":
      return punchupService.reportPain(payload.sessionClientId, payload.pain);
    case "complete":
      return punchupService.completeSession(payload.sessionClientId, payload.payload);
    case "gym":
      return punchupService.logGym(payload.payload);
  }
}

async function recordRejection(item: QueuedSet, error: unknown) {
  await addRejected({
    clientId: item.clientId,
    sessionId: item.sessionId,
    userId: item.userId,
    exerciseName: item.payload.exerciseName,
    seriesOrder: item.payload.seriesOrder,
    message: error instanceof Error ? error.message : "Recusada pelo servidor",
    at: Date.now(),
  });
}

export function completionClientId(sessionId: string): string {
  return `complete-${sessionId}`;
}

export function ratingsClientId(sessionId: string): string {
  return `ratings-${sessionId}`;
}

export function newClientId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
