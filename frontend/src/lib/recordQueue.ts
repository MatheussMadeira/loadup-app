"use client";

import { get, set } from "idb-keyval";

import { sessionService } from "@/services/sessionService";
import {
  AddRecordPayload,
  AddRecordResponse,
  CompleteSessionPayload,
  CompleteSessionResponse,
} from "@/types";

import { createOfflineQueue, QueuedRecord } from "./offlineQueue";

const QUEUE_KEY = "loadup-offline-records";
const REJECTED_KEY = "loadup-rejected-records";

export type QueuePayload = AddRecordPayload | CompleteSessionPayload;
export type QueueResponse = AddRecordResponse | CompleteSessionResponse;
export type QueuedItem = QueuedRecord<QueuePayload>;
export type QueuedSet = QueuedRecord<AddRecordPayload>;

export const isRecordItem = (item: QueuedItem): item is QueuedSet =>
  item.kind !== "complete";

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
    if (item.kind === "complete") {
      const rejected = await getRejected(item.userId, item.sessionId);
      if (rejected.length) throw new SessionHasRejectedRecordsError(rejected);
      return sessionService.completeSession(
        item.sessionId,
        item.payload as CompleteSessionPayload,
      );
    }
    return sessionService.addRecord(item.sessionId, {
      ...(item.payload as AddRecordPayload),
      clientId: item.clientId,
    });
  },
  onSent: async (item, result) => {
    if (isRecordItem(item)) await clearRejectedSlot(item);
    emit({ type: "sent", item, result });
  },
  onDropped: async (item, error) => {
    if (isRecordItem(item)) await recordRejection(item, error);
    emit({ type: "dropped", item, error });
  },
});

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

export function newClientId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
