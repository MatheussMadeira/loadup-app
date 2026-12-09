import {
  dehydrate,
  hydrate,
  MutationObserver,
  onlineManager,
  QueryClient,
} from "@tanstack/react-query";
import {
  persistQueryClientRestore,
  persistQueryClientSave,
} from "@tanstack/react-query-persist-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A rede cai no meio do treino (modo avião depois de algumas séries), em cada
 * tela do fluxo: execução, descanso, conclusão e Home. Tudo com o QueryClient
 * de verdade do app (mesmos padrões) e o React Query real; só a rede, o
 * IndexedDB e o serviço de progressão são simulados.
 */

const db = new Map<string, unknown>();
vi.mock("idb-keyval", () => ({
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => {
    db.set(key, structuredClone(value));
  },
  del: async (key: string) => {
    db.delete(key);
  },
}));

const networkDown = () => Object.assign(new TypeError("Failed to fetch"), { kind: "network" });
const addRecord = vi.fn();
const completeSession = vi.fn();
const getTodaySession = vi.fn();
vi.mock("@/services/sessionService", () => ({
  sessionService: {
    addRecord: (...args: unknown[]) => addRecord(...args),
    completeSession: (...args: unknown[]) => completeSession(...args),
    getTodaySession: (...args: unknown[]) => getTodaySession(...args),
  },
}));

const startSession = vi.fn();
vi.mock("@/services/programService", () => ({
  programService: {
    startSession: (...args: unknown[]) => startSession(...args),
    logActivity: vi.fn(),
  },
}));

const getChart = vi.fn();
vi.mock("@/services/progressionService", () => ({
  progressionService: { getChart: (...args: unknown[]) => getChart(...args) },
}));

const { createQueryClient, syncOnlineStatus } = await import("./queryClient");
const { shouldPersistQuery, toDiskState, queryPersister, QUERY_CACHE_BUSTER, QUERY_CACHE_MAX_AGE } =
  await import("./queryPersister");
const { recordQueue, completionClientId } = await import("./recordQueue");
const { RecordQueuedError } = await import("./offlineQueue");
const { chartLastWeight, CHART_LOOKUP_TIMEOUT_MS } = await import("./chartLastWeight");
const { bestEffort } = await import("./bestEffort");
const { buildLocalSession, homeSession } = await import("./program");
const { resolveDisplayValue } = await import("./resolveDisplayValue");
const { mergePending, TODAY_KEY } = await import("@/hooks/useSession");
const { tokenStorage } = await import("./tokenStorage");

const USER = "u1";
const TODAY = "2026-12-08";
const fakeJwt = (sub: string) =>
  `e30.${Buffer.from(JSON.stringify({ sub })).toString("base64url")}.sig`;

function seriesItem(n: number, sessionId: string) {
  return {
    kind: "record" as const,
    clientId: `rec-${n}`,
    sessionId,
    userId: USER,
    payload: {
      exerciseName: "Supino",
      seriesType: "working" as const,
      seriesOrder: n,
      weight: 80,
      repsCompleted: 8,
      restTime: 90,
    },
    createdAt: n,
    attempts: 0,
  };
}

function localWorkoutA() {
  return buildLocalSession({
    clientId: "start-a",
    userId: USER,
    date: TODAY,
    workoutId: "w-a",
    workoutName: "A",
    createdAt: Date.parse(`${TODAY}T10:00:00Z`),
  });
}

/** Mutação como o app monta (useAddRecord/useCompleteSession): passa pela fila. */
function submitThroughApp(client: QueryClient, item: Parameters<typeof recordQueue.submit>[0]) {
  const observer = new MutationObserver(client, { mutationFn: () => recordQueue.submit(item) });
  return observer.mutate();
}

beforeEach(() => {
  db.clear();
  addRecord.mockReset();
  completeSession.mockReset();
  getTodaySession.mockReset();
  getChart.mockReset();
  startSession.mockReset();
  localStorage.clear();
  tokenStorage.set(fakeJwt(USER));
  onlineManager.setOnline(true);
});

afterEach(() => {
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

describe("execução: série registrada depois que a rede cai", () => {
  it("vai para a fila do aparelho na hora, em vez de ficar pausada só na memória", async () => {
    const client = createQueryClient();
    addRecord.mockRejectedValue(networkDown());
    onlineManager.setOnline(false); // modo avião

    const sessionId = "s-real";
    await expect(submitThroughApp(client, seriesItem(3, sessionId))).rejects.toBeInstanceOf(
      RecordQueuedError,
    );

    // Gravada no IndexedDB: sobrevive a recarregar a página sem rede.
    const queued = await recordQueue.list(USER);
    expect(queued.map((i) => i.clientId)).toEqual(["rec-3"]);
  });

  it("depois de recarregar sem rede, o treino iniciado offline volta com as séries da fila", async () => {
    const client = createQueryClient();
    addRecord.mockRejectedValue(networkDown());
    startSession.mockRejectedValue(networkDown());
    onlineManager.setOnline(false);
    const session = localWorkoutA();

    // Treino A iniciado já sem rede (o início também vai para a fila).
    await submitThroughApp(client, {
      kind: "start",
      clientId: "start-a",
      sessionId: session._id,
      userId: USER,
      payload: { workoutId: "w-a", workoutName: "A", date: TODAY },
      createdAt: 0,
      attempts: 0,
    }).catch(() => {});
    await submitThroughApp(client, seriesItem(1, session._id)).catch(() => {});
    await submitThroughApp(client, seriesItem(2, session._id)).catch(() => {});

    // Página nova: só o que está no aparelho.
    const restored = await mergePending(session);
    expect(restored.records?.map((r) => r.seriesOrder)).toEqual([1, 2]);
  });
});

describe("descanso: card da próxima série com a rede caída", () => {
  it("sem rede e sem cache, resolve na hora (sem buscar) e usa o peso da série anterior", async () => {
    const client = createQueryClient();
    onlineManager.setOnline(false);

    const chartLast = await chartLastWeight(client, "Supino", "working");
    expect(chartLast).toBeNull();
    expect(getChart).not.toHaveBeenCalled();
    expect(resolveDisplayValue({ chartLast, previousInSession: 80 })).toBe(80);
  });

  it("sem rede, usa o gráfico que já estava em cache", async () => {
    const client = createQueryClient();
    client.setQueryData(["progression", "chart", "Supino", "working"], {
      chartData: [{ weight: 70 }, { weight: 82.5 }],
    });
    onlineManager.setOnline(false);

    await expect(chartLastWeight(client, "Supino", "working")).resolves.toBe(82.5);
  });

  it("rede que não responde (sinal ruim): desiste no teto, o descanso não trava", async () => {
    vi.useFakeTimers();
    const client = createQueryClient();
    getChart.mockReturnValue(new Promise(() => {}));

    const pending = chartLastWeight(client, "Supino", "working");
    await vi.advanceTimersByTimeAsync(CHART_LOOKUP_TIMEOUT_MS);

    await expect(pending).resolves.toBeNull();
  });

  it("rede caindo durante a busca (erro): segue sem o peso do gráfico", async () => {
    const client = createQueryClient();
    getChart.mockRejectedValue(networkDown());

    await expect(chartLastWeight(client, "Supino", "working")).resolves.toBeNull();
  });
});

describe("conclusão com a rede caída", () => {
  it("concluir entra na fila e responde, em vez de ficar pausado sem nunca navegar", async () => {
    const client = createQueryClient();
    completeSession.mockRejectedValue(networkDown());
    onlineManager.setOnline(false);
    const sessionId = "s-real";

    await expect(
      submitThroughApp(client, {
        kind: "complete",
        clientId: completionClientId(sessionId),
        sessionId,
        userId: USER,
        payload: { status: "completed", completedAt: `${TODAY}T11:00:00.000Z` },
        createdAt: 10,
        attempts: 0,
      }),
    ).rejects.toBeInstanceOf(RecordQueuedError);

    const queued = await recordQueue.list(USER);
    expect(queued.map((i) => i.kind)).toEqual(["complete"]);
    // A tela de concluído lê a sessão com a conclusão da fila por cima.
    const shown = await mergePending({ ...localWorkoutA(), _id: sessionId });
    expect(shown.status).toBe("completed");
  });

  it("salvar o peso sugerido de um alerta sem rede avisa e deixa o treino seguir", async () => {
    const onError = vi.fn();
    const advance = vi.fn();

    const ok = await bestEffort(() => Promise.reject(networkDown()), onError);
    advance();

    expect(ok).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(advance).toHaveBeenCalled();
  });
});

describe("Home com a rede caída no meio do treino", () => {
  it("as queries da Home não saem da memória (nem do disco) durante um treino longo", async () => {
    vi.useFakeTimers();
    const client = createQueryClient();
    client.setQueryData(["program", "next"], { options: [] });

    // 90 min de treino sem a Home montada.
    await vi.advanceTimersByTimeAsync(90 * 60_000);

    expect(client.getQueryData(["program", "next"])).toBeDefined();
  });

  it("refetch que falhou sem rede continua no disco, e volta como dado bom", async () => {
    const client = createQueryClient();
    client.setQueryData(TODAY_KEY, localWorkoutA());
    getTodaySession.mockRejectedValue(networkDown());
    await client
      .fetchQuery({ queryKey: TODAY_KEY, queryFn: () => getTodaySession(), retry: false, staleTime: 0 })
      .catch(() => {});
    expect(client.getQueryState(TODAY_KEY)?.status).toBe("error");

    const onDisk = toDiskState({
      timestamp: Date.now(),
      buster: QUERY_CACHE_BUSTER,
      clientState: dehydrate(client, { shouldDehydrateQuery: shouldPersistQuery }),
    });
    const reopened = createQueryClient();
    hydrate(reopened, JSON.parse(JSON.stringify(onDisk.clientState)));

    expect(reopened.getQueryState(TODAY_KEY)?.status).toBe("success");
    expect(reopened.getQueryData(TODAY_KEY)).toMatchObject({ workoutId: "w-a" });
  });

  it("buscas transitórias continuam fora do disco", () => {
    const client = createQueryClient();
    client.setQueryData(["exerciseSearch", "sup", undefined], []);
    const state = dehydrate(client, { shouldDehydrateQuery: shouldPersistQuery });
    expect(state.queries).toHaveLength(0);
  });

  it("status do Coach não vai para o disco (as mensagens vão)", () => {
    const client = createQueryClient();
    client.setQueryData(["coach", "status"], { configured: false });
    client.setQueryData(["coach", "messages"], []);
    const state = dehydrate(client, { shouldDehydrateQuery: shouldPersistQuery });
    expect(state.queries.map((q) => q.queryKey)).toEqual([["coach", "messages"]]);
  });

  it("app reaberto sem rede: abre do disco, não busca, e mostra 'Continuar treino A'", async () => {
    // Antes: treino A em andamento, cache gravado no IndexedDB.
    const before = createQueryClient();
    const inProgress = { ...localWorkoutA(), status: "active" as const };
    before.setQueryData(TODAY_KEY, inProgress);
    before.setQueryData(["program", "next"], { options: [{ workoutId: "w-a" }], todaySession: null });
    await persistQueryClientSave({
      queryClient: before,
      persister: queryPersister,
      buster: QUERY_CACHE_BUSTER,
      dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
    });
    await new Promise((r) => setTimeout(r, 1100)); // throttle do persister

    // Recarregou em modo avião: o React Query 5 começaria achando que há rede.
    onlineManager.setOnline(true);
    Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true });
    syncOnlineStatus();
    expect(onlineManager.isOnline()).toBe(false);

    const after = createQueryClient();
    await persistQueryClientRestore({
      queryClient: after,
      persister: queryPersister,
      maxAge: QUERY_CACHE_MAX_AGE,
      buster: QUERY_CACHE_BUSTER,
    });

    // A tela pede de novo a sessão de hoje: fica pausada, sem virar erro.
    getTodaySession.mockRejectedValue(networkDown());
    void after.refetchQueries({ queryKey: TODAY_KEY });
    await Promise.resolve();
    expect(getTodaySession).not.toHaveBeenCalled();
    expect(after.getQueryState(TODAY_KEY)?.status).toBe("success");

    const cachedToday = after.getQueryData<typeof inProgress>(TODAY_KEY);
    const today = homeSession(cachedToday, null, TODAY);
    expect(today).toMatchObject({ workoutId: "w-a", status: "active" });
  }, 10_000);
});
