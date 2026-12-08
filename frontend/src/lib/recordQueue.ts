"use client";

import { get, set } from "idb-keyval";

import { sessionService } from "@/services/sessionService";
import { AddRecordPayload, AddRecordResponse } from "@/types";

import { createOfflineQueue, QueuedRecord } from "./offlineQueue";

const QUEUE_KEY = "loadup-offline-records";

export type QueuedSet = QueuedRecord<AddRecordPayload>;

/**
 * Fila de séries do app, em IndexedDB (mesmo banco do cache do React Query,
 * chave própria). Sobrevive a fechar a aba, perder a sessão e logout: os itens
 * levam o userId e só são enviados quando esse usuário estiver logado.
 */
export const recordQueue = createOfflineQueue<AddRecordPayload, AddRecordResponse>({
  storage: {
    read: async () => (await get<QueuedSet[]>(QUEUE_KEY)) ?? [],
    write: (items) => set(QUEUE_KEY, items),
  },
  send: (item) =>
    sessionService.addRecord(item.sessionId, {
      ...item.payload,
      clientId: item.clientId,
    }),
});

export function newClientId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
