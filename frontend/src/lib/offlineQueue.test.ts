import { describe, expect, it, vi } from "vitest";

import {
  createOfflineQueue,
  isPermanentFailure,
  QueuedRecord,
  RecordQueuedError,
  RecordRejectedError,
} from "./offlineQueue";

type Payload = { n: number };

function memoryStorage(initial: QueuedRecord<Payload>[] = []) {
  let items = [...initial];
  return {
    read: async () => [...items],
    write: async (next: QueuedRecord<Payload>[]) => {
      items = [...next];
    },
    peek: () => items,
  };
}

function item(n: number, userId = "u1"): QueuedRecord<Payload> {
  return {
    clientId: `client-${n}`,
    sessionId: "s1",
    userId,
    payload: { n },
    createdAt: n,
    attempts: 0,
  };
}

const httpError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });
const networkError = () => Object.assign(new Error("offline"), { kind: "network" });

describe("isPermanentFailure", () => {
  it("4xx comuns são permanentes; 401, 408, 429, 5xx e rede não", () => {
    expect(isPermanentFailure(httpError(400))).toBe(true);
    expect(isPermanentFailure(httpError(404))).toBe(true);
    expect(isPermanentFailure(httpError(409))).toBe(true);
    expect(isPermanentFailure(httpError(401))).toBe(false);
    expect(isPermanentFailure(httpError(408))).toBe(false);
    expect(isPermanentFailure(httpError(429))).toBe(false);
    expect(isPermanentFailure(httpError(503))).toBe(false);
    expect(isPermanentFailure(networkError())).toBe(false);
  });
});

describe("offlineQueue", () => {
  it("submit com sucesso devolve a resposta e esvazia a fila", async () => {
    const storage = memoryStorage();
    const send = vi.fn(async (i: QueuedRecord<Payload>) => `ok-${i.payload.n}`);
    const queue = createOfflineQueue({ storage, send });

    await expect(queue.submit(item(1))).resolves.toBe("ok-1");
    expect(storage.peek()).toEqual([]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("falha de rede mantém a série na fila e rejeita com RecordQueuedError", async () => {
    const storage = memoryStorage();
    const send = vi.fn(async () => {
      throw networkError();
    });
    const queue = createOfflineQueue({ storage, send });

    await expect(queue.submit(item(1))).rejects.toBeInstanceOf(RecordQueuedError);
    expect(storage.peek()).toHaveLength(1);
    expect(storage.peek()[0].attempts).toBe(1);
  });

  it("401 (refresh já falhou) é transitório: a série espera o login", async () => {
    const storage = memoryStorage();
    const queue = createOfflineQueue({
      storage,
      send: async () => {
        throw httpError(401);
      },
    });

    await expect(queue.submit(item(1))).rejects.toBeInstanceOf(RecordQueuedError);
    expect(storage.peek()).toHaveLength(1);
  });

  it("recusa permanente remove da fila, avisa e rejeita com RecordRejectedError", async () => {
    const storage = memoryStorage();
    const onDropped = vi.fn();
    const queue = createOfflineQueue({
      storage,
      send: async () => {
        throw httpError(409);
      },
      onDropped,
    });

    await expect(queue.submit(item(1))).rejects.toBeInstanceOf(RecordRejectedError);
    expect(storage.peek()).toEqual([]);
    expect(onDropped).toHaveBeenCalledTimes(1);
  });

  it("drain envia em ordem e para no primeiro erro transitório", async () => {
    const storage = memoryStorage([item(1), item(2), item(3)]);
    const sent: number[] = [];
    const queue = createOfflineQueue({
      storage,
      send: async (i: QueuedRecord<Payload>) => {
        if (i.payload.n === 2) throw networkError();
        sent.push(i.payload.n);
        return "ok";
      },
    });

    const result = await queue.drain("u1");

    expect(sent).toEqual([1]);
    expect(result).toEqual({ sent: 1, dropped: 0, remaining: 2 });
    expect(storage.peek().map((i) => i.payload.n)).toEqual([2, 3]);
  });

  it("recusa permanente no meio não trava o resto da fila", async () => {
    const storage = memoryStorage([item(1), item(2), item(3)]);
    const queue = createOfflineQueue({
      storage,
      send: async (i: QueuedRecord<Payload>) => {
        if (i.payload.n === 2) throw httpError(400);
        return "ok";
      },
    });

    await expect(queue.drain("u1")).resolves.toEqual({ sent: 2, dropped: 1, remaining: 0 });
  });

  it("só envia itens do usuário logado", async () => {
    const storage = memoryStorage([item(1, "u1"), item(2, "u2")]);
    const send = vi.fn(async () => "ok");
    const queue = createOfflineQueue({ storage, send });

    await queue.drain("u1");

    expect(send).toHaveBeenCalledTimes(1);
    expect(storage.peek().map((i) => i.userId)).toEqual(["u2"]);
  });

  it("drains simultâneos não enviam a mesma série duas vezes", async () => {
    const storage = memoryStorage([item(1), item(2)]);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const send = vi.fn(async () => {
      await gate;
      return "ok";
    });
    const queue = createOfflineQueue({ storage, send });

    const a = queue.drain("u1");
    const b = queue.drain("u1");
    release();
    await Promise.all([a, b]);

    expect(send).toHaveBeenCalledTimes(2);
    expect(storage.peek()).toEqual([]);
  });

  it("série registrada durante um envio entra na passada seguinte", async () => {
    const storage = memoryStorage([item(1)]);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const sent: number[] = [];
    const queue = createOfflineQueue({
      storage,
      send: async (i: QueuedRecord<Payload>) => {
        if (i.payload.n === 1) await gate;
        sent.push(i.payload.n);
        return `ok-${i.payload.n}`;
      },
    });

    const first = queue.drain("u1");
    const second = queue.submit(item(2));
    release();

    await expect(second).resolves.toBe("ok-2");
    await first;
    expect(sent).toEqual([1, 2]);
    expect(storage.peek()).toEqual([]);
  });

  it("enqueue ignora clientId repetido", async () => {
    const storage = memoryStorage();
    const queue = createOfflineQueue({ storage, send: async () => "ok" });

    await queue.enqueue(item(1));
    await queue.enqueue(item(1));

    expect(storage.peek()).toHaveLength(1);
  });

  it("assinantes recebem a fila a cada mudança", async () => {
    const storage = memoryStorage();
    const queue = createOfflineQueue({ storage, send: async () => "ok" });
    const sizes: number[] = [];
    queue.subscribe((items) => sizes.push(items.length));

    await queue.submit(item(1));

    expect(sizes).toEqual([1, 0]);
  });

  describe("conclusão do treino na fila", () => {
    const completion = (sessionId = "s1"): QueuedRecord<Payload> => ({
      kind: "complete",
      clientId: `complete-${sessionId}`,
      sessionId,
      userId: "u1",
      payload: { n: 0 },
      createdAt: 0,
      attempts: 0,
    });

    it("série registrada depois da conclusão entra antes dela (mesma sessão)", async () => {
      const storage = memoryStorage();
      const queue = createOfflineQueue({ storage, send: async () => "ok" });

      await queue.enqueue(item(1));
      await queue.enqueue(completion("s1"));
      await queue.enqueue(item(2));

      expect(storage.peek().map((i) => i.clientId)).toEqual([
        "client-1",
        "client-2",
        "complete-s1",
      ]);
    });

    it("notas do treino vão depois da conclusão e a última vence", async () => {
      const storage = memoryStorage();
      const queue = createOfflineQueue({ storage, send: async () => "ok" });
      const ratings = (n: number): QueuedRecord<Payload> => ({
        kind: "ratings",
        clientId: "ratings-s1",
        sessionId: "s1",
        userId: "u1",
        payload: { n },
        createdAt: 0,
        attempts: 0,
      });

      await queue.enqueue(item(1));
      await queue.enqueue(completion("s1"));
      await queue.enqueue(ratings(7));
      await queue.enqueue(ratings(8));

      expect(storage.peek().map((i) => i.clientId)).toEqual(["client-1", "complete-s1", "ratings-s1"]);
      expect(storage.peek()[2].payload).toEqual({ n: 8 });
    });

    it("série de outra sessão não passa à frente de conclusão alheia", async () => {
      const storage = memoryStorage();
      const queue = createOfflineQueue({ storage, send: async () => "ok" });

      await queue.enqueue(completion("s0"));
      await queue.enqueue({ ...item(1), sessionId: "s1" });

      expect(storage.peek().map((i) => i.clientId)).toEqual(["complete-s0", "client-1"]);
    });

    it("conclusão espera as séries: série presa por rede segura a conclusão", async () => {
      const storage = memoryStorage([item(1), completion("s1")]);
      const send = vi.fn(async (i: QueuedRecord<Payload>) => {
        if (i.kind !== "complete") throw networkError();
        return "done";
      });
      const queue = createOfflineQueue({ storage, send });

      await queue.drain("u1");

      expect(send).toHaveBeenCalledTimes(1);
      expect(storage.peek()).toHaveLength(2);
    });

    it("conclusão repetida (duplo toque) entra uma vez só", async () => {
      const storage = memoryStorage();
      const queue = createOfflineQueue({ storage, send: async () => "ok" });

      await queue.enqueue(completion());
      await queue.enqueue(completion());

      expect(storage.peek()).toHaveLength(1);
    });
  });

  it("erro num callback não transforma envio bem-sucedido em falha", async () => {
    const storage = memoryStorage();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const queue = createOfflineQueue({
      storage,
      send: async () => "ok",
      onSent: () => {
        throw new Error("boom");
      },
    });

    await expect(queue.submit(item(1))).resolves.toBe("ok");
    expect(storage.peek()).toEqual([]);
    spy.mockRestore();
  });
});
