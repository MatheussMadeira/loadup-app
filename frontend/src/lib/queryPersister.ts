"use client";

import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import type { Query } from "@tanstack/react-query";
import type { PersistedClient } from "@tanstack/react-query-persist-client";
import { del, get, set } from "idb-keyval";

const CACHE_KEY = "loadup-query-cache";

/**
 * Bump manual: qualquer mudanca no formato dos dados vindos da API deve
 * incrementar isso, senao um cache antigo pode ser reidratado com um shape que
 * a UI nao entende mais.
 */
// v2 (fase R): o cache antigo guardava os tipos de série com os nomes anteriores.
export const QUERY_CACHE_BUSTER = "v2";

/**
 * Quanto tempo um cache em disco ainda vale a pena restaurar. Mais longo do que
 * o staleTime de proposito: o objetivo aqui nao e evitar refetch (o React Query
 * revalida assim que ha rede), e sim ter o que mostrar quando *nao* ha rede —
 * academia em subsolo, avião, etc.
 */
export const QUERY_CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

/**
 * Buscas sao transitorias e crescem sem limite conforme o usuario digita.
 * Persistir isso so inflaria o cache em disco sem nenhum ganho offline.
 */
const TRANSIENT_KEYS = ["exerciseSearch", "users"];

/**
 * Vai para o disco toda query com dados, inclusive as que estão em erro.
 * Antes só entrava "success": com a rede caindo no meio do treino, o refetch
 * da sessão de hoje ou do programa falhava, a query virava erro e saía do
 * IndexedDB na gravação seguinte. A Home aberta sem sinal ficava sem nada.
 */
export function shouldPersistQuery(query: Query): boolean {
  if (query.state.data === undefined) return false;

  const root = query.queryKey[0];
  if (typeof root === "string" && TRANSIENT_KEYS.includes(root)) return false;
  // Status do Coach (configurado, uso do dia) só vale fresco: um "não
  // configurado" antigo no disco escondia o Coach depois da chave entrar.
  if (root === "coach" && query.queryKey[1] === "status") return false;
  // Avisos do "Antes do treino" dependem do dia: um de ontem no disco engana.
  if (root === "punchup" && query.queryKey[1] === "precheck") return false;

  return true;
}

/**
 * O que vai para o disco é o último dado bom. Uma query que estava em erro
 * (refetch sem rede) é gravada como sucesso, com os mesmos dados: ao reabrir,
 * a tela não deve tratar o cache como falha, e o erro em si (um objeto que
 * nem sobrevive ao JSON) não ajuda ninguém depois.
 */
export function toDiskState(client: PersistedClient): PersistedClient {
  return {
    ...client,
    clientState: {
      ...client.clientState,
      queries: client.clientState.queries.map((q) =>
        q.state.status === "error" && q.state.data !== undefined
          ? {
              ...q,
              state: {
                ...q.state,
                status: "success" as const,
                error: null,
                fetchFailureReason: null,
                fetchFailureCount: 0,
                fetchStatus: "idle" as const,
              },
            }
          : q,
      ),
    },
  };
}

const noopStorage = {
  getItem: async () => null,
  setItem: async () => {},
  removeItem: async () => {},
};

// O IndexedDB pode simplesmente nao estar disponivel (Safari em navegacao
// privada, storage cheio, politicas de site). Nesse caso o app tem que seguir
// funcionando normalmente, so sem cache entre sessoes — por isso tudo aqui
// falha em silencio em vez de propagar.
const indexedDbStorage = {
  getItem: async (key: string) => {
    try {
      return (await get<string>(key)) ?? null;
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string) => {
    try {
      await set(key, value);
    } catch {}
  },
  removeItem: async (key: string) => {
    try {
      await del(key);
    } catch {}
  },
};

export const queryPersister = createAsyncStoragePersister({
  // Em SSR nao existe IndexedDB; o no-op deixa o provider montar sem
  // condicional e o cache real assume assim que hidrata no cliente.
  storage: typeof window === "undefined" ? noopStorage : indexedDbStorage,
  key: CACHE_KEY,
  throttleTime: 1000,
  serialize: (client) => JSON.stringify(toDiskState(client)),
});

/** Usado no logout — os dados em disco sao de um usuario que saiu. */
export async function clearPersistedQueryCache(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    await del(CACHE_KEY);
  } catch {
    // Cache em disco indisponivel (modo privado, storage cheio): o
    // queryClient.clear() em memoria ja cobre o essencial.
  }
}
