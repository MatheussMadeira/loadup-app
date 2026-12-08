import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * public/sw.js roda num contexto isolado com um `self` falso.
 * I10: todo push vira notificação visível. M3: ícone no caminho que existe.
 */
const SW_SOURCE = readFileSync(
  fileURLToPath(new URL("../../public/sw.js", import.meta.url)),
  "utf8",
);

type Listener = (event: unknown) => void;

function loadWorker({ focused }: { focused: boolean }) {
  const listeners = new Map<string, Listener>();
  const close = vi.fn();
  const registration = {
    showNotification: vi.fn(async () => {}),
    getNotifications: vi.fn(async () => [{ close }]),
    pushManager: { subscribe: vi.fn(async () => ({})) },
  };
  const self = {
    addEventListener: (type: string, fn: Listener) => listeners.set(type, fn),
    registration,
    clients: {
      matchAll: vi.fn(async () => [{ focused }]),
      openWindow: vi.fn(),
    },
  };
  vm.runInNewContext(SW_SOURCE, { self, setTimeout, Promise, console });

  async function push(data: unknown) {
    let pending: Promise<unknown> = Promise.resolve();
    listeners.get("push")!({
      data: data === undefined ? null : { json: () => data },
      waitUntil: (p: Promise<unknown>) => {
        pending = p;
      },
    });
    return pending;
  }
  return { push, registration, close };
}

describe("service worker: push", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("app em segundo plano: notificação normal, com o ícone que existe", async () => {
    const sw = loadWorker({ focused: false });

    const done = sw.push({ title: "Descanso encerrado!", body: "Hora de voltar" });
    await vi.runAllTimersAsync();
    await done;

    expect(sw.registration.showNotification).toHaveBeenCalledWith(
      "Descanso encerrado!",
      expect.objectContaining({
        body: "Hora de voltar",
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        silent: false,
        renotify: true,
      }),
    );
    expect(sw.close).not.toHaveBeenCalled();
  });

  it("app em foco: ainda mostra (silenciosa) e fecha em seguida", async () => {
    const sw = loadWorker({ focused: true });

    const done = sw.push({ title: "Descanso encerrado!", body: "x" });
    await vi.runAllTimersAsync();
    await done;

    expect(sw.registration.showNotification).toHaveBeenCalledTimes(1);
    expect(sw.registration.showNotification).toHaveBeenCalledWith(
      "Descanso encerrado!",
      expect.objectContaining({ silent: true }),
    );
    expect(sw.close).toHaveBeenCalled();
  });

  it("push sem corpo usa o texto padrão", async () => {
    const sw = loadWorker({ focused: false });

    const done = sw.push(undefined);
    await vi.runAllTimersAsync();
    await done;

    expect(sw.registration.showNotification).toHaveBeenCalledWith(
      "Descanso encerrado!",
      expect.anything(),
    );
  });
});
