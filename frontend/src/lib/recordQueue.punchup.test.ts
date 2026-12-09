import { beforeEach, describe, expect, it, vi } from "vitest";

// PunchUp pela fila offline: início, dor e conclusão pelo clientId da sessão.
const db = new Map<string, unknown>();
vi.mock("idb-keyval", () => ({
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => {
    db.set(key, structuredClone(value));
  },
}));
vi.mock("@/services/sessionService", () => ({ sessionService: {} }));
vi.mock("@/services/programService", () => ({ programService: {} }));

const calls: string[] = [];
const fail = { on: null as string | null, error: null as unknown };
const step = (name: string) => async (...args: unknown[]) => {
  if (fail.on === name) throw fail.error;
  calls.push(`${name}:${String(args[0])}`);
  return { ok: name };
};
vi.mock("@/services/punchupService", () => ({
  punchupService: {
    startSession: step("start"),
    reportPain: step("pain"),
    completeSession: step("complete"),
    logGym: (payload: { durationMin?: number }) => step("gym")(payload.durationMin),
  },
}));

const { punchupQueueId, recordQueue } = await import("./recordQueue");
const { RecordQueuedError } = await import("./offlineQueue");

const item = (op: "start" | "pain" | "complete", n = 1) => ({
  kind: "punchup" as const,
  clientId: punchupQueueId(op, "sess-abc123"),
  sessionId: "punchup-sess-abc123",
  userId: "u1",
  payload:
    op === "start"
      ? { op, sessionClientId: "sess-abc123", choice: { slug: "beg-1" } }
      : op === "pain"
        ? { op, sessionClientId: "sess-abc123", pain: { outcome: "stopped" as const } }
        : {
            op,
            sessionClientId: "sess-abc123",
            payload: { slug: "beg-1", workSec: 600, durationSec: 1800, shadowRoundsDone: 4, completedAll: true, breath: 7, technique: 7, effort: 7 },
          },
  createdAt: n,
  attempts: 0,
});

beforeEach(() => {
  db.clear();
  calls.length = 0;
  fail.on = null;
});

describe("PunchUp na fila offline", () => {
  it("sem rede: guarda início, dor e conclusão; com rede, envia na ordem", async () => {
    fail.on = "start";
    fail.error = Object.assign(new Error("offline"), { kind: "network" });
    await recordQueue.enqueue(item("start", 1));
    await recordQueue.enqueue(item("pain", 2));
    await expect(recordQueue.submit(item("complete", 3))).rejects.toBeInstanceOf(RecordQueuedError);
    expect(await recordQueue.list("u1")).toHaveLength(3);

    fail.on = null;
    const result = await recordQueue.drain("u1");
    expect(result).toMatchObject({ sent: 3, remaining: 0 });
    expect(calls).toEqual(["start:sess-abc123", "pain:sess-abc123", "complete:sess-abc123"]);
  });

  it("repetir o início não duplica o item", async () => {
    fail.on = "start";
    fail.error = Object.assign(new Error("offline"), { kind: "network" });
    await recordQueue.enqueue(item("start"));
    await recordQueue.enqueue(item("start"));
    expect(await recordQueue.list("u1")).toHaveLength(1);
  });

  it("boxe na academia com rede devolve a resposta", async () => {
    const out = await recordQueue.submit({
      kind: "punchup",
      clientId: "pu-gym-1",
      sessionId: "punchup-gym",
      userId: "u1",
      payload: { op: "gym", payload: { durationMin: 60 } },
      createdAt: 1,
      attempts: 0,
    });
    expect(out).toEqual({ ok: "gym" });
    expect(calls).toEqual(["gym:60"]);
  });
});
