import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * public/sw.js roda num contexto isolado com `self`, `caches` e `fetch`
 * falsos.
 * I10: todo push vira notificação visível. M3: ícone no caminho que existe.
 * I21: o app abre offline, e o HTML guardado sai sempre com o CSP que veio
 * junto com ele.
 */
const SW_SOURCE = readFileSync(
  fileURLToPath(new URL("../../public/sw.js", import.meta.url)),
  "utf8",
);
const ORIGIN = "https://app.loadup.test";

type Listener = (event: unknown) => void;

/** Cache API em memória: guarda a Response inteira e devolve cópias. */
class FakeCache {
  entries = new Map<string, Response>();
  private key(k: RequestInfo) {
    return typeof k === "string" ? new URL(k, ORIGIN).href : k.url;
  }
  async match(k: RequestInfo) {
    return this.entries.get(this.key(k))?.clone();
  }
  async put(k: RequestInfo, response: Response) {
    this.entries.set(this.key(k), response);
  }
  async keys() {
    return [...this.entries.keys()].map((u) => new Request(u));
  }
  async delete(k: RequestInfo) {
    return this.entries.delete(this.key(k));
  }
}

class FakeCacheStorage {
  stores = new Map<string, FakeCache>();
  async open(name: string) {
    if (!this.stores.has(name)) this.stores.set(name, new FakeCache());
    return this.stores.get(name)!;
  }
  async keys() {
    return [...this.stores.keys()];
  }
  async delete(name: string) {
    return this.stores.delete(name);
  }
}

/** Resposta "do próprio site" (type basic), como o navegador entrega. */
function siteResponse(body: string, init: ResponseInit = {}) {
  const res = new Response(body, { status: 200, ...init });
  Object.defineProperty(res, "type", { value: "basic" });
  return res;
}

/** HTML com nonce no <script> e o CSP correspondente no cabeçalho. */
function page(nonce: string, extra = "") {
  return siteResponse(
    `<html><script nonce="${nonce}" src="/_next/static/chunks/main-abc.js"></script>${extra}</html>`,
    {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "content-security-policy-report-only": `script-src 'nonce-${nonce}' 'strict-dynamic'`,
      },
    },
  );
}

function loadWorker(opts: { focused?: boolean; version?: string; active?: boolean } = {}) {
  const listeners = new Map<string, Listener>();
  const close = vi.fn();
  const caches = new FakeCacheStorage();
  /** Respostas da rede por caminho; ausente = sem rede. */
  const network = new Map<string, () => Response>();
  const fetch = vi.fn(async (input: RequestInfo | { url: string }) => {
    const url = new URL(typeof input === "string" ? input : input.url, ORIGIN);
    const make = network.get(url.pathname);
    if (!make) throw new TypeError("Failed to fetch");
    return make();
  });
  const registration = {
    active: opts.active ? {} : null,
    showNotification: vi.fn(async () => {}),
    getNotifications: vi.fn(async () => [{ close }]),
    pushManager: { subscribe: vi.fn(async () => ({})) },
  };
  const self = {
    location: { href: `${ORIGIN}/sw.js?v=${opts.version ?? "v2"}`, origin: ORIGIN },
    addEventListener: (type: string, fn: Listener) => listeners.set(type, fn),
    registration,
    skipWaiting: vi.fn(async () => {}),
    clients: {
      matchAll: vi.fn(async () => [{ focused: opts.focused ?? false }]),
      openWindow: vi.fn(),
      claim: vi.fn(async () => {}),
    },
  };
  vm.runInNewContext(SW_SOURCE, {
    self,
    caches,
    fetch,
    URL,
    Request,
    Response,
    Headers,
    setTimeout,
    clearTimeout,
    Promise,
    Set,
    console,
  });

  /** Dispara um evento com waitUntil; devolve a promessa dele. */
  function lifecycle(type: string, extra: object = {}) {
    let pending: Promise<unknown> = Promise.resolve();
    listeners.get(type)!({
      ...extra,
      waitUntil: (p: Promise<unknown>) => {
        pending = p;
      },
    });
    return pending;
  }

  async function push(data: unknown) {
    return lifecycle("push", { data: data === undefined ? null : { json: () => data } });
  }

  /** Dispara fetch; devolve a Response do respondWith ou null se não interceptou. */
  async function request(path: string, init: { mode?: string; method?: string; origin?: string } = {}) {
    let responded: Promise<Response> | null = null;
    listeners.get("fetch")!({
      request: { url: `${init.origin ?? ORIGIN}${path}`, mode: init.mode ?? "cors", method: init.method ?? "GET" },
      respondWith: (p: Promise<Response>) => {
        responded = p;
      },
    });
    return responded ? await responded : null;
  }
  const navigate = (path: string) => request(path, { mode: "navigate" });

  return { push, lifecycle, request, navigate, registration, close, caches, network, fetch, self };
}

const PRECACHED = [
  "/",
  "/login",
  "/home",
  "/train",
  "/progress",
  "/history",
  "/friends",
  "/training-plan",
  "/program",
  "/session/completed",
];

const nonceIn = (text: string) => /nonce="([^"]+)"/.exec(text)?.[1];
const nonceInCsp = (csp: string | null) => /'nonce-([^']+)'/.exec(csp ?? "")?.[1];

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

describe("service worker: navegação offline com CSP (I21)", () => {
  it("online: devolve a rede e guarda a resposta inteira (corpo + cabeçalhos)", async () => {
    const sw = loadWorker();
    sw.network.set("/train", () => page("n-1"));

    const res = await sw.navigate("/train?x=1");

    expect(await res!.text()).toContain('nonce="n-1"');
    const stored = sw.caches.stores.get("loadup-pages-v2")!.entries.get(`${ORIGIN}/train`)!;
    expect(nonceInCsp(stored.headers.get("content-security-policy-report-only"))).toBe("n-1");
    expect(nonceIn(await stored.clone().text())).toBe("n-1");
  });

  it("offline: serve a cópia guardada com o CSP que veio junto com ela, nunca misturado", async () => {
    const sw = loadWorker();
    sw.network.set("/train", () => page("n-1"));
    await sw.navigate("/train");
    sw.network.set("/train", () => page("n-2")); // nova visita: entrada trocada inteira
    await sw.navigate("/train");
    sw.network.delete("/train"); // sem rede

    const res = (await sw.navigate("/train"))!;
    const body = await res.text();

    expect(res.status).toBe(200);
    expect(nonceIn(body)).toBe("n-2");
    expect(nonceInCsp(res.headers.get("content-security-policy-report-only"))).toBe("n-2");
  });

  it("resposta que não é 200 não substitui a cópia boa", async () => {
    const sw = loadWorker();
    sw.network.set("/home", () => page("bom"));
    await sw.navigate("/home");
    sw.network.set("/home", () => siteResponse("erro", { status: 500 }));

    expect((await sw.navigate("/home"))!.status).toBe(500);
    sw.network.delete("/home");

    const res = (await sw.navigate("/home"))!;
    expect(nonceIn(await res.text())).toBe("bom");
    expect(nonceInCsp(res.headers.get("content-security-policy-report-only"))).toBe("bom");
  });

  it("offline numa tela nunca aberta: página offline sem scripts e sem CSP de outra página", async () => {
    const sw = loadWorker();

    const res = (await sw.navigate("/session/2026-12-01"))!;
    const body = await res.text();

    expect(res.status).toBe(503);
    expect(body).toContain("Você está offline");
    expect(body).not.toContain("<script");
    expect(res.headers.get("content-security-policy-report-only")).toBeNull();
  });

  it("API, POST e outra origem não são interceptados", async () => {
    const sw = loadWorker();
    expect(await sw.request("/api/csp-report", { method: "POST" })).toBeNull();
    expect(await sw.request("/api/share")).toBeNull();
    expect(await sw.request("/sessions", { origin: "https://loadup-api.onrender.com" })).toBeNull();
  });
});

describe("service worker: estáticos, instalação e atualização (I21)", () => {
  it("chunk do Next vem do cache depois da primeira vez", async () => {
    const sw = loadWorker();
    sw.network.set("/_next/static/chunks/main-abc.js", () => siteResponse("js"));

    await sw.request("/_next/static/chunks/main-abc.js");
    sw.network.clear();
    const res = await sw.request("/_next/static/chunks/main-abc.js");

    expect(await res!.text()).toBe("js");
    expect(sw.fetch).toHaveBeenCalledTimes(1);
  });

  it("instalação guarda as rotas principais e os chunks citados no HTML", async () => {
    const sw = loadWorker({ active: false });
    for (const route of PRECACHED) {
      sw.network.set(route, () => page(`n${route}`, '<link rel="stylesheet" href="/_next/static/css/app-1.css">'));
    }
    sw.network.set("/_next/static/chunks/main-abc.js", () => siteResponse("js"));
    sw.network.set("/_next/static/css/app-1.css", () => siteResponse("css"));

    await sw.lifecycle("install");

    const pages = sw.caches.stores.get("loadup-pages-v2")!;
    expect(pages.entries.size).toBe(PRECACHED.length);
    const statics = sw.caches.stores.get("loadup-static-r1")!;
    expect([...statics.entries.keys()].sort()).toEqual([
      `${ORIGIN}/_next/static/chunks/main-abc.js`,
      `${ORIGIN}/_next/static/css/app-1.css`,
    ]);
    // primeira instalação assume logo
    expect(sw.self.skipWaiting).toHaveBeenCalled();
  });

  it("rede cai no meio do treino: home, treino, programa e conclusão abrem do cache da instalação", async () => {
    const sw = loadWorker({ active: false });
    for (const route of PRECACHED) sw.network.set(route, () => page(`n${route}`));
    await sw.lifecycle("install");
    sw.network.clear(); // modo avião

    for (const route of ["/home", "/train", "/program", "/session/completed"]) {
      const res = (await sw.navigate(route))!;
      expect(res.status).toBe(200);
      expect(nonceIn(await res.text())).toBe(`n${route}`);
    }
  });

  it("atualização (já há worker ativo) espera o usuário; SKIP_WAITING ativa", async () => {
    const sw = loadWorker({ active: true });

    await sw.lifecycle("install");
    expect(sw.self.skipWaiting).not.toHaveBeenCalled();

    await sw.lifecycle("message", { data: { type: "SKIP_WAITING" } });
    expect(sw.self.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it("ativação apaga as páginas de versões antigas e os estáticos de antes da fase R", async () => {
    const sw = loadWorker({ version: "v2" });
    await sw.caches.open("loadup-pages-v1");
    await sw.caches.open("loadup-pages-v2");
    await sw.caches.open("loadup-static");
    await sw.caches.open("loadup-static-r1");

    await sw.lifecycle("activate");

    expect((await sw.caches.keys()).sort()).toEqual(["loadup-pages-v2", "loadup-static-r1"]);
    expect(sw.self.clients.claim).toHaveBeenCalled();
  });
});
