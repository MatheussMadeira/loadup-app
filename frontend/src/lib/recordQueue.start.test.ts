import { beforeEach, describe, expect, it, vi } from "vitest";

// Início de sessão do programa feito sem rede (fila "start").
const db = new Map<string, unknown>();
vi.mock("idb-keyval", () => ({
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => {
    db.set(key, structuredClone(value));
  },
}));

const addRecord = vi.fn();
const completeSession = vi.fn();
vi.mock("@/services/sessionService", () => ({
  sessionService: {
    addRecord: (...args: unknown[]) => addRecord(...args),
    completeSession: (...args: unknown[]) => completeSession(...args),
  },
}));
const startSession = vi.fn();
const logActivity = vi.fn();
vi.mock("@/services/programService", () => ({
  programService: {
    startSession: (...args: unknown[]) => startSession(...args),
    logActivity: (...args: unknown[]) => logActivity(...args),
  },
}));

const { completionClientId, getRejected, onQueueEvent, recordQueue } = await import("./recordQueue");
const { RecordQueuedError, RecordRejectedError } = await import("./offlineQueue");
const { localSessionId, resolveLocalSessionId } = await import("./localSession");

const offline = () => Object.assign(new Error("offline"), { kind: "network" });
const httpError = (status: number, code?: string) =>
  Object.assign(new Error(`HTTP ${status}`), { status, code });

const LOCAL = localSessionId("start-1");

const start = () => ({
  kind: "start" as const,
  clientId: "start-1",
  sessionId: LOCAL,
  userId: "u1",
  payload: { workoutId: "wA", workoutName: "A", date: "2026-12-08" },
  createdAt: 1,
  attempts: 0,
});

const series = (n: number) => ({
  kind: "record" as const,
  clientId: `rec-${n}`,
  sessionId: LOCAL,
  userId: "u1",
  payload: {
    exerciseName: "Supino",
    seriesType: "working" as const,
    seriesOrder: n,
    weight: 80,
    repsCompleted: 8,
    restTime: 120,
  },
  createdAt: 1 + n,
  attempts: 0,
});

const completion = () => ({
  kind: "complete" as const,
  clientId: completionClientId(LOCAL),
  sessionId: LOCAL,
  userId: "u1",
  payload: { status: "completed" as const, ratings: { effort: 8, sleep: 7, boxing: 6 } },
  createdAt: 50,
  attempts: 0,
});

beforeEach(() => {
  db.clear();
  addRecord.mockReset();
  completeSession.mockReset();
  startSession.mockReset();
  logActivity.mockReset();
});

describe("início do treino do programa sem rede", () => {
  it("fica na fila com séries e conclusão; ao voltar a rede vai tudo para a sessão real", async () => {
    startSession.mockRejectedValue(offline());
    await expect(recordQueue.submit(start())).rejects.toBeInstanceOf(RecordQueuedError);
    await expect(recordQueue.submit(series(1))).rejects.toBeInstanceOf(RecordQueuedError);
    await expect(recordQueue.submit(series(2))).rejects.toBeInstanceOf(RecordQueuedError);
    await expect(recordQueue.submit(completion())).rejects.toBeInstanceOf(RecordQueuedError);
    expect(addRecord).not.toHaveBeenCalled();

    startSession.mockResolvedValue({ session: { _id: "real-1" } });
    addRecord.mockResolvedValue({ session: { _id: "real-1" } });
    completeSession.mockResolvedValue({ session: { _id: "real-1" } });
    const result = await recordQueue.drain("u1");

    expect(result).toEqual({ sent: 4, dropped: 0, remaining: 0 });
    expect(startSession).toHaveBeenCalledWith({ workoutId: "wA", clientId: "start-1", date: "2026-12-08" });
    expect(addRecord.mock.calls.map((c) => c[0])).toEqual(["real-1", "real-1"]);
    expect(addRecord.mock.calls[0][1]).toMatchObject({ clientId: "rec-1", seriesOrder: 1 });
    expect(completeSession).toHaveBeenCalledWith("real-1", expect.objectContaining({ ratings: { effort: 8, sleep: 7, boxing: 6 } }));
    expect(await resolveLocalSessionId(LOCAL)).toBe("real-1");
  });

  it("série registrada depois do início aceito é reescrita para a sessão real", async () => {
    startSession.mockResolvedValue({ session: { _id: "real-1" } });
    await recordQueue.submit(start());
    addRecord.mockRejectedValue(offline());
    await expect(recordQueue.submit(series(1))).rejects.toBeInstanceOf(RecordQueuedError);
    // O item ficou com o id local (a tela ainda não trocou), mas o envio usa o mapa.
    addRecord.mockResolvedValue({ session: { _id: "real-1" } });
    await recordQueue.drain("u1");
    expect(addRecord.mock.calls.at(-1)?.[0]).toBe("real-1");
  });

  it("início recusado de vez: séries e conclusão saem da fila com um aviso só", async () => {
    startSession.mockRejectedValue(offline());
    await recordQueue.submit(start()).catch(() => undefined);
    await recordQueue.submit(series(1)).catch(() => undefined);
    await recordQueue.submit(completion()).catch(() => undefined);

    const events: string[] = [];
    const off = onQueueEvent((e) => events.push(`${e.type}:${e.item.kind}`));
    startSession.mockRejectedValue(httpError(409, "ALREADY_TRAINED_TODAY"));
    const result = await recordQueue.drain("u1");
    off();

    expect(result.remaining).toBe(0);
    expect(events).toEqual(["dropped:start"]);
    expect(addRecord).not.toHaveBeenCalled();
    expect(completeSession).not.toHaveBeenCalled();
    expect(await getRejected("u1", LOCAL)).toEqual([]);
  });

  it("recusa no envio na hora chega como RecordRejectedError com o code da API", async () => {
    startSession.mockRejectedValue(httpError(409, "ALREADY_TRAINED_TODAY"));
    const error = await recordQueue.submit(start()).catch((e) => e);
    expect(error).toBeInstanceOf(RecordRejectedError);
    expect((error.cause as { code: string }).code).toBe("ALREADY_TRAINED_TODAY");
  });

  it("boxe offline vai na fila e é enviado depois", async () => {
    logActivity.mockRejectedValue(offline());
    const item = {
      kind: "activity" as const,
      clientId: "boxing-2026-12-08",
      sessionId: "",
      userId: "u1",
      payload: { type: "boxing" as const, date: "2026-12-08" },
      createdAt: 1,
      attempts: 0,
    };
    await expect(recordQueue.submit(item)).rejects.toBeInstanceOf(RecordQueuedError);
    logActivity.mockResolvedValue({ _id: "a1" });
    await recordQueue.drain("u1");
    expect(logActivity).toHaveBeenLastCalledWith({ type: "boxing", date: "2026-12-08" });
    expect(await recordQueue.list("u1")).toEqual([]);
  });
});
