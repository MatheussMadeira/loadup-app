import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Edição de série pela fila offline: um item por série (clientId dela), a
 * última edição vence e é aplicada depois do registro da própria série.
 */

const db = new Map<string, unknown>();
vi.mock("idb-keyval", () => ({
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => {
    db.set(key, structuredClone(value));
  },
}));

const calls: string[] = [];
const addRecord = vi.fn();
const updateRecordByClientId = vi.fn();
const completeSession = vi.fn();
vi.mock("@/services/sessionService", () => ({
  sessionService: {
    addRecord: (...args: unknown[]) => addRecord(...args),
    updateRecordByClientId: (...args: unknown[]) => updateRecordByClientId(...args),
    completeSession: (...args: unknown[]) => completeSession(...args),
  },
}));
const startSession = vi.fn();
vi.mock("@/services/programService", () => ({
  programService: {
    startSession: (...args: unknown[]) => startSession(...args),
    logActivity: vi.fn(),
  },
}));

const { completionClientId, getRejected, recordQueue, updateClientId } = await import("./recordQueue");
const { RecordQueuedError } = await import("./offlineQueue");
const { mergePending, applyRecordChanges } = await import("@/hooks/useSession");
const { tokenStorage } = await import("./tokenStorage");

const USER = "u1";
const offline = () => Object.assign(new TypeError("Failed to fetch"), { kind: "network" });
const httpError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });
const fakeJwt = (sub: string) => `e30.${Buffer.from(JSON.stringify({ sub })).toString("base64url")}.sig`;

let clock = 0;
const series = (n: number, sessionId = "s1") => ({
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
  createdAt: ++clock,
  attempts: 0,
});
const edit = (n: number, changes: Record<string, number>, sessionId = "s1") => ({
  kind: "update" as const,
  clientId: updateClientId(`rec-${n}`),
  sessionId,
  userId: USER,
  payload: { recordClientId: `rec-${n}`, changes },
  createdAt: ++clock,
  attempts: 0,
});

const settle = (p: Promise<unknown>) => p.catch((e) => e);

beforeEach(() => {
  db.clear();
  calls.length = 0;
  localStorage.clear();
  tokenStorage.set(fakeJwt(USER));
  for (const fn of [addRecord, updateRecordByClientId, completeSession, startSession]) fn.mockReset();
});

function online() {
  addRecord.mockImplementation(async (_s: string, p: { clientId: string }) => {
    calls.push(`record ${p.clientId}`);
    return { session: {} };
  });
  updateRecordByClientId.mockImplementation(async (s: string, clientId: string, changes: unknown) => {
    calls.push(`update ${s} ${clientId} ${JSON.stringify(changes)}`);
    return { _id: s, records: [] };
  });
  completeSession.mockImplementation(async () => {
    calls.push("complete");
    return { session: {} };
  });
}

describe("edição de série na fila offline", () => {
  it("sem rede: a segunda edição substitui a primeira, e vai depois do registro da série", async () => {
    addRecord.mockRejectedValue(offline());
    updateRecordByClientId.mockRejectedValue(offline());

    await settle(recordQueue.submit(series(1)));
    await settle(recordQueue.submit(series(2)));
    const first = await settle(recordQueue.submit(edit(1, { weight: 82.5 })));
    await settle(recordQueue.submit(edit(1, { weight: 85, repsCompleted: 6 })));

    expect(first).toBeInstanceOf(RecordQueuedError);
    const queued = await recordQueue.list(USER);
    expect(queued.map((i) => i.clientId)).toEqual(["rec-1", "rec-2", "edit-rec-1"]);
    expect(queued[2].payload).toEqual({ recordClientId: "rec-1", changes: { weight: 85, repsCompleted: 6 } });

    online();
    await recordQueue.drain(USER);
    expect(calls).toEqual([
      "record rec-1",
      "record rec-2",
      'update s1 rec-1 {"weight":85,"repsCompleted":6}',
    ]);
    expect(await recordQueue.list(USER)).toEqual([]);
  });

  it("série já enviada: a edição vai pelo clientId", async () => {
    online();
    await recordQueue.submit(series(1));
    await recordQueue.submit(edit(1, { restTime: 120 }));
    expect(calls).toEqual(["record rec-1", 'update s1 rec-1 {"restTime":120}']);
  });

  it("edição feita durante o envio da anterior não se perde: vai na passada seguinte", async () => {
    online();
    await recordQueue.submit(series(1));
    calls.length = 0;
    let release!: () => void;
    updateRecordByClientId.mockImplementationOnce(async (s: string, clientId: string, changes: unknown) => {
      await new Promise<void>((r) => (release = r));
      calls.push(`update ${s} ${clientId} ${JSON.stringify(changes)}`);
      return { _id: s, records: [] };
    });

    const firstSend = recordQueue.submit(edit(1, { weight: 82.5 }));
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    const second = recordQueue.submit(edit(1, { weight: 90 }));
    release();
    await settle(firstSend);
    await second;

    expect(calls).toEqual(['update s1 rec-1 {"weight":82.5}', 'update s1 rec-1 {"weight":90}']);
    expect(await recordQueue.list(USER)).toEqual([]);
  });

  it("treino iniciado sem rede: a edição espera o início e vai com o id do servidor", async () => {
    startSession.mockRejectedValue(offline());
    addRecord.mockRejectedValue(offline());
    updateRecordByClientId.mockRejectedValue(offline());
    const local = "local:start-a";
    await settle(
      recordQueue.submit({
        kind: "start",
        clientId: "start-a",
        sessionId: local,
        userId: USER,
        payload: { workoutId: "w-a", workoutName: "A", date: "2026-12-08" },
        createdAt: ++clock,
        attempts: 0,
      }),
    );
    await settle(recordQueue.submit(series(1, local)));
    await settle(recordQueue.submit(edit(1, { weight: 70 }, local)));

    online();
    startSession.mockImplementation(async () => {
      calls.push("start");
      return { session: { _id: "real-1" } };
    });
    await recordQueue.drain(USER);

    expect(calls).toEqual(["start", "record rec-1", 'update real-1 rec-1 {"weight":70}']);
  });

  it("edição depois de a conclusão entrar na fila: a conclusão continua por último", async () => {
    addRecord.mockRejectedValue(offline());
    completeSession.mockRejectedValue(offline());
    updateRecordByClientId.mockRejectedValue(offline());
    await settle(recordQueue.submit(series(1)));
    await settle(
      recordQueue.submit({
        kind: "complete",
        clientId: completionClientId("s1"),
        sessionId: "s1",
        userId: USER,
        payload: { status: "completed", completedAt: "2026-12-08T11:00:00.000Z" },
        createdAt: ++clock,
        attempts: 0,
      }),
    );
    await settle(recordQueue.submit(edit(1, { weight: 75 })));

    expect((await recordQueue.list(USER)).map((i) => i.kind)).toEqual(["record", "update", "complete"]);
  });

  it("edição recusada de vez sai da fila sem bloquear a conclusão", async () => {
    updateRecordByClientId.mockRejectedValue(httpError(404));
    await settle(recordQueue.submit(edit(9, { weight: 75 })));

    expect(await recordQueue.list(USER)).toEqual([]);
    expect(await getRejected(USER, "s1")).toEqual([]);
  });
});

describe("tela com edições pendentes", () => {
  it("o que vem do servidor recebe as edições da fila por cima, inclusive em série ainda não enviada", async () => {
    addRecord.mockRejectedValue(offline());
    updateRecordByClientId.mockRejectedValue(offline());
    await settle(recordQueue.submit(series(2)));
    await settle(recordQueue.submit(edit(1, { weight: 100 })));
    await settle(recordQueue.submit(edit(2, { repsCompleted: 12 })));

    const fromServer = {
      _id: "s1",
      records: [{ _id: "r1", clientId: "rec-1", exerciseName: "Supino", seriesOrder: 1, weight: 80, repsCompleted: 8 }],
    } as never;
    const shown = await mergePending(fromServer);

    expect(shown.records?.map((r) => [r.clientId, r.weight, r.repsCompleted])).toEqual([
      ["rec-1", 100, 8],
      ["rec-2", 80, 12],
    ]);
  });

  it("applyRecordChanges só mexe na série do clientId", () => {
    const records = [
      { _id: "a", clientId: "rec-1", weight: 80 },
      { _id: "b", clientId: "rec-2", weight: 80 },
    ] as never;
    expect(applyRecordChanges(records, "rec-2", { weight: 90 }).map((r) => r.weight)).toEqual([80, 90]);
  });
});
