import { describe, expect, it, vi } from "vitest";

import { watchServiceWorkerUpdates } from "./serviceWorkerUpdates";

/** I21: atualização só quando o usuário toca; reload uma vez, nunca na 1ª instalação. */
type Handler = () => void;

function fakeWorker() {
  const handlers: Handler[] = [];
  return {
    state: "installing" as ServiceWorkerState,
    postMessage: vi.fn(),
    addEventListener: (_: string, h: Handler) => handlers.push(h),
    fire(state: ServiceWorkerState) {
      this.state = state;
      handlers.forEach((h) => h());
    },
  };
}

function setup({ controller, waiting }: { controller: boolean; waiting?: ReturnType<typeof fakeWorker> }) {
  const containerHandlers = new Map<string, Handler>();
  const regHandlers = new Map<string, Handler>();
  const registration = {
    waiting: waiting ?? null,
    installing: null as ReturnType<typeof fakeWorker> | null,
    addEventListener: (type: string, h: Handler) => regHandlers.set(type, h),
  };
  const container = {
    controller: controller ? {} : null,
    register: vi.fn(async () => registration),
    addEventListener: (type: string, h: Handler) => containerHandlers.set(type, h),
    removeEventListener: vi.fn(),
  };
  const onUpdateReady = vi.fn();
  const reload = vi.fn();
  const dispose = watchServiceWorkerUpdates({
    container: container as unknown as ServiceWorkerContainer,
    scriptUrl: "/sw.js?v=abc",
    onUpdateReady,
    reload,
  });
  const flush = () => new Promise((r) => setTimeout(r, 0));
  return { container, registration, regHandlers, containerHandlers, onUpdateReady, reload, dispose, flush };
}

describe("watchServiceWorkerUpdates", () => {
  it("registra com a versão e sem cache HTTP do sw.js", async () => {
    const t = setup({ controller: true });
    await t.flush();
    expect(t.container.register).toHaveBeenCalledWith("/sw.js?v=abc", {
      scope: "/",
      updateViaCache: "none",
    });
  });

  it("worker novo instalado: oferece atualizar; o toque manda SKIP_WAITING", async () => {
    const t = setup({ controller: true });
    await t.flush();
    const worker = fakeWorker();
    t.registration.installing = worker;
    t.regHandlers.get("updatefound")!();
    worker.fire("installed");

    expect(t.onUpdateReady).toHaveBeenCalledTimes(1);
    expect(worker.postMessage).not.toHaveBeenCalled();
    t.onUpdateReady.mock.calls[0][0]();
    expect(worker.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });

    t.containerHandlers.get("controllerchange")!();
    t.containerHandlers.get("controllerchange")!();
    expect(t.reload).toHaveBeenCalledTimes(1);
  });

  it("worker esperando desde a visita anterior também é oferecido", async () => {
    const waiting = fakeWorker();
    const t = setup({ controller: true, waiting });
    await t.flush();
    expect(t.onUpdateReady).toHaveBeenCalledTimes(1);
  });

  it("primeira instalação: nada a oferecer e sem reload no claim", async () => {
    const t = setup({ controller: false });
    await t.flush();
    const worker = fakeWorker();
    t.registration.installing = worker;
    t.regHandlers.get("updatefound")!();
    worker.fire("installed");
    t.containerHandlers.get("controllerchange")!();

    expect(t.onUpdateReady).not.toHaveBeenCalled();
    expect(t.reload).not.toHaveBeenCalled();
  });
});
