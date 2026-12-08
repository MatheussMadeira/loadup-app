import { get, set } from "idb-keyval";

/**
 * Sessão do modo programa iniciada sem rede: até o POST /program/sessions
 * sair da fila, ela existe só no aparelho com o id "local:<clientId>". As
 * séries e a conclusão entram na fila com esse id; quando o início é aceito,
 * o mapa local → real é gravado e os itens da fila são reescritos.
 */
export const LOCAL_SESSION_PREFIX = "local:";
const MAP_KEY = "loadup-session-ids";
const MAX_ENTRIES = 20;

export const isLocalSessionId = (id: string | undefined | null): boolean =>
  typeof id === "string" && id.startsWith(LOCAL_SESSION_PREFIX);

export const localSessionId = (clientId: string) => `${LOCAL_SESSION_PREFIX}${clientId}`;

type SessionIdMap = Array<{ local: string; real: string }>;

export async function resolveLocalSessionId(localId: string): Promise<string | null> {
  const map = (await get<SessionIdMap>(MAP_KEY)) ?? [];
  return map.find((e) => e.local === localId)?.real ?? null;
}

export async function saveSessionIdMapping(localId: string, realId: string): Promise<void> {
  const map = ((await get<SessionIdMap>(MAP_KEY)) ?? []).filter((e) => e.local !== localId);
  await set(MAP_KEY, [...map, { local: localId, real: realId }].slice(-MAX_ENTRIES));
}

/** Item da fila cuja sessão local nunca vai existir no servidor (início recusado). */
export class OrphanedSessionError extends Error {
  readonly status = 409;
  readonly code = "SESSION_START_REJECTED";
  constructor() {
    super("O início deste treino foi recusado pelo servidor.");
    this.name = "OrphanedSessionError";
  }
}

/** O início da sessão ainda está na fila: o item espera (erro transitório). */
export class SessionStartPendingError extends Error {
  constructor() {
    super("Início do treino ainda não enviado.");
    this.name = "SessionStartPendingError";
  }
}
