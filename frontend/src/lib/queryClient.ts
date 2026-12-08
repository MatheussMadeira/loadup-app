import { onlineManager, QueryClient } from "@tanstack/react-query";

/**
 * Quanto tempo uma query sem ninguém olhando fica na memória. Tem que ser pelo
 * menos o maxAge do cache em disco (QUERY_CACHE_MAX_AGE, 7 dias): o persister
 * grava só o que está na memória, então com os 5 min de antes as queries da
 * tela inicial saíam do IndexedDB no meio de um treino longo, e a Home abria
 * vazia sem rede.
 */
export const OFFLINE_GC_TIME = 7 * 24 * 60 * 60 * 1000;

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        staleTime: 30_000,
        gcTime: OFFLINE_GC_TIME,
      },
      mutations: {
        // As mutações do treino passam pela fila offline (lib/recordQueue),
        // que já sabe guardar e reenviar. No modo padrão ("online") o React
        // Query pausava a mutação sem rede ANTES de chamar a fila: a série
        // só ficava no cache da tela e se perdia ao recarregar a página.
        // As que não usam a fila falham na hora e mostram o erro.
        networkMode: "always",
      },
    },
  });
}

export const queryClient = createQueryClient();

/**
 * O React Query 5 sempre começa achando que há rede e só muda com os eventos
 * online/offline. Aberto já sem sinal (o caso do PWA recarregado no meio do
 * treino), ele tentava buscar tudo, as queries viravam erro e a tela tratava
 * como "sem dados". Com isso elas ficam pausadas e mostram o cache.
 */
export function syncOnlineStatus(): void {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    onlineManager.setOnline(false);
  }
}

syncOnlineStatus();
