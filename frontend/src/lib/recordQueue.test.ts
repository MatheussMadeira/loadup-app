import { beforeEach, describe, expect, it, vi } from "vitest";

// IndexedDB em memória e serviço de sessão simulado.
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

const {
  completionClientId,
  getRejected,
  clearRejected,
  onQueueEvent,
  recordQueue,
  SessionHasRejectedRecordsError,
} = await import("./recordQueue");
const { RecordQueuedError, RecordRejectedError } = await import("./offlineQueue");

const httpError = (status: number, message = `HTTP ${status}`) =>
  Object.assign(new Error(message), { status });
const offline = () => Object.assign(new Error("offline"), { kind: "network" });

function series(n: number, sessionId = "s1") {
  return {
    kind: "record" as const,
    clientId: `rec-${n}-${sessionId}`,
    sessionId,
    userId: "u1",
    payload: {
      exerciseName: "Supino",
      seriesType: "working" as const,
      seriesOrder: n,
      weight: 80,
      repsCompleted: 8,
      restTime: 120,
    },
    createdAt: n,
    attempts: 0,
  };
}

function completion(sessionId = "s1") {
  return {
    kind: "complete" as const,
    clientId: completionClientId(sessionId),
    sessionId,
    userId: "u1",
    payload: { status: "completed" as const, completedAt: "2026-12-08T10:00:00.000Z" },
    createdAt: 99,
    attempts: 0,
  };
}

beforeEach(() => {
  db.clear();
  addRecord.mockReset();
  completeSession.mockReset();
});

describe("recordQueue: conclusão offline", () => {
  it("online: envia as séries e depois a conclusão, com o completedAt do aparelho", async () => {
    const calls: string[] = [];
    addRecord.mockImplementation(async (_s: string, p: { seriesOrder: number }) => {
      calls.push(`record-${p.seriesOrder}`);
      return { session: {} };
    });
    completeSession.mockImplementation(async (_s: string, p: unknown) => {
      calls.push("complete");
      expect(p).toEqual({ status: "completed", completedAt: "2026-12-08T10:00:00.000Z" });
      return { session: { status: "completed" }, repRangeAlerts: [] };
    });

    await recordQueue.enqueue(series(1));
    await recordQueue.enqueue(series(2));
    await expect(recordQueue.submit(completion())).resolves.toEqual({
      session: { status: "completed" },
      repRangeAlerts: [],
    });
    expect(calls).toEqual(["record-1", "record-2", "complete"]);
  });

  it("série manda o clientId junto para o backend deduplicar", async () => {
    addRecord.mockResolvedValue({ session: {} });
    await recordQueue.submit(series(1));
    expect(addRecord).toHaveBeenCalledWith(
      "s1",
      expect.objectContaining({ clientId: "rec-1-s1", seriesOrder: 1 }),
    );
  });

  it("offline: a conclusão fica guardada (RecordQueuedError) e sai quando a rede volta", async () => {
    addRecord.mockRejectedValue(offline());
    await recordQueue.enqueue(series(1));
    await expect(recordQueue.submit(completion())).rejects.toBeInstanceOf(RecordQueuedError);
    expect(completeSession).not.toHaveBeenCalled();

    addRecord.mockResolvedValue({ session: {} });
    completeSession.mockResolvedValue({ session: {}, repRangeAlerts: [] });
    const sent: string[] = [];
    const off = onQueueEvent((e) => e.type === "sent" && sent.push(e.item.clientId));

    await expect(recordQueue.drain("u1")).resolves.toMatchObject({ sent: 2, remaining: 0 });
    expect(sent).toEqual(["rec-1-s1", completionClientId("s1")]);
    off();
  });

  it("série recusada de vez bloqueia a conclusão da mesma sessão", async () => {
    addRecord.mockRejectedValue(httpError(400, "peso inválido"));
    await recordQueue.enqueue(series(1));

    const error = await recordQueue.submit(completion()).catch((e) => e);

    expect(error).toBeInstanceOf(RecordRejectedError);
    expect((error as InstanceType<typeof RecordRejectedError>).cause).toBeInstanceOf(
      SessionHasRejectedRecordsError,
    );
    expect(completeSession).not.toHaveBeenCalled();
    const rejected = await getRejected("u1", "s1");
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({ exerciseName: "Supino", seriesOrder: 1, message: "peso inválido" });
    expect(await recordQueue.list("u1")).toEqual([]);
  });

  it("recusa em outra sessão não bloqueia esta", async () => {
    addRecord.mockRejectedValueOnce(httpError(404));
    await recordQueue.submit(series(1, "outra")).catch(() => undefined);
    completeSession.mockResolvedValue({ session: {}, repRangeAlerts: [] });

    await expect(recordQueue.submit(completion("s1"))).resolves.toBeTruthy();
  });

  it("refazer a série recusada e ter sucesso libera a conclusão", async () => {
    addRecord.mockRejectedValueOnce(httpError(400));
    await recordQueue.submit(series(3)).catch(() => undefined);
    expect(await getRejected("u1", "s1")).toHaveLength(1);

    addRecord.mockResolvedValue({ session: {} });
    await recordQueue.submit({ ...series(3), clientId: "rec-3-redo" });

    expect(await getRejected("u1", "s1")).toEqual([]);
  });

  it("clearRejected (concluir assim mesmo) libera a conclusão", async () => {
    addRecord.mockRejectedValueOnce(httpError(400));
    await recordQueue.submit(series(1)).catch(() => undefined);
    await clearRejected("u1", "s1");
    completeSession.mockResolvedValue({ session: {}, repRangeAlerts: [] });

    await expect(recordQueue.submit(completion())).resolves.toBeTruthy();
  });

  it("item gravado antes do campo kind é tratado como série", async () => {
    const { kind: _ignored, ...legacy } = series(1);
    db.set("loadup-offline-records", [legacy]);
    addRecord.mockResolvedValue({ session: {} });

    await recordQueue.drain("u1");

    expect(addRecord).toHaveBeenCalledTimes(1);
    expect(completeSession).not.toHaveBeenCalled();
  });
});
