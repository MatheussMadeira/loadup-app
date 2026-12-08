import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient, ApiError, NetworkError, setAuthFailureHandler } from "./apiClient";
import { __resetAuthSessionForTests, fetchWithTimeout } from "./authSession";
import { tokenStorage } from "./tokenStorage";

function jwt(payload: Record<string, unknown>): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256" })}.${b64({ ...payload, jti: Math.random() })}.sig`;
}

const nowSec = () => Math.floor(Date.now() / 1000);

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type Route = (url: string, init: RequestInit) => Response | Promise<Response>;

function stubFetch(route: Route) {
  const fn = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) =>
    route(String(input), init),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

const authHeader = (init: RequestInit) => new Headers(init.headers).get("Authorization");
const calls = (fetchFn: ReturnType<typeof stubFetch>, part: string) =>
  fetchFn.mock.calls.filter(([url]) => String(url).includes(part)).length;

let onAuthFailure: ReturnType<typeof vi.fn>;

beforeEach(() => {
  localStorage.clear();
  __resetAuthSessionForTests();
  onAuthFailure = vi.fn(() => tokenStorage.clear());
  setAuthFailureHandler(onAuthFailure);
  tokenStorage.setTokens({
    token: jwt({ sub: "u1", exp: nowSec() + 3600 }),
    refreshToken: "refresh-1",
    expiresIn: 3600,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  setAuthFailureHandler(null);
});

describe("apiClient + refresh", () => {
  it("401 → renova uma vez → repete a requisição com o token novo", async () => {
    const fresh = jwt({ sub: "u1", exp: nowSec() + 3600 });
    const fetchFn = stubFetch((url, init) => {
      if (url.endsWith("/auth/refresh")) {
        expect(JSON.parse(String(init.body))).toEqual({ refreshToken: "refresh-1" });
        return json(200, { token: fresh, refreshToken: "refresh-2", expiresIn: 3600 });
      }
      return authHeader(init) === `Bearer ${fresh}`
        ? json(200, { ok: true })
        : json(401, { message: "Unauthorized" });
    });

    await expect(apiClient.get("/training-sessions/today")).resolves.toEqual({ ok: true });
    expect(calls(fetchFn, "/auth/refresh")).toBe(1);
    expect(tokenStorage.get()).toBe(fresh);
    expect(tokenStorage.getRefresh()).toBe("refresh-2");
    expect(onAuthFailure).not.toHaveBeenCalled();
  });

  it("vários 401 ao mesmo tempo disparam um único refresh", async () => {
    const fresh = jwt({ sub: "u1", exp: nowSec() + 3600 });
    const fetchFn = stubFetch(async (url, init) => {
      if (url.endsWith("/auth/refresh")) {
        await new Promise((r) => setTimeout(r, 20));
        return json(200, { token: fresh, refreshToken: "refresh-2", expiresIn: 3600 });
      }
      return authHeader(init) === `Bearer ${fresh}` ? json(200, {}) : json(401, {});
    });

    await Promise.all([apiClient.get("/a"), apiClient.get("/b"), apiClient.post("/c", {})]);

    expect(calls(fetchFn, "/auth/refresh")).toBe(1);
  });

  it("refresh recusado chama o handler de sessão expirada e lança 401", async () => {
    stubFetch((url) =>
      url.endsWith("/auth/refresh") ? json(401, {}) : json(401, {}),
    );

    const error = await apiClient.get("/x").catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(401);
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
    expect(tokenStorage.get()).toBeNull();
  });

  it("sem rede no refresh: não desloga e sobe NetworkError", async () => {
    stubFetch((url) => {
      if (url.endsWith("/auth/refresh")) throw new TypeError("Failed to fetch");
      return json(401, {});
    });

    await expect(apiClient.get("/x")).rejects.toBeInstanceOf(NetworkError);
    expect(onAuthFailure).not.toHaveBeenCalled();
    expect(tokenStorage.getRefresh()).toBe("refresh-1");
  });

  it("5xx no refresh também não desloga", async () => {
    stubFetch((url) => (url.endsWith("/auth/refresh") ? json(503, {}) : json(401, {})));

    await expect(apiClient.get("/x")).rejects.toBeInstanceOf(ApiError);
    expect(onAuthFailure).not.toHaveBeenCalled();
    expect(tokenStorage.getRefresh()).toBe("refresh-1");
  });

  it("requisição sem rede vira NetworkError, sem deslogar", async () => {
    stubFetch(() => {
      throw new TypeError("Failed to fetch");
    });

    await expect(apiClient.get("/x")).rejects.toBeInstanceOf(NetworkError);
    expect(onAuthFailure).not.toHaveBeenCalled();
  });

  it("409 no refresh: aceita o par que outra aba acabou de gravar", async () => {
    const otherTab = jwt({ sub: "u1", exp: nowSec() + 3600 });
    stubFetch((url, init) => {
      if (url.endsWith("/auth/refresh")) {
        tokenStorage.setTokens({ token: otherTab, refreshToken: "refresh-other", expiresIn: 3600 });
        return json(409, {});
      }
      return authHeader(init) === `Bearer ${otherTab}` ? json(200, { ok: 1 }) : json(401, {});
    });

    await expect(apiClient.get("/x")).resolves.toEqual({ ok: 1 });
    expect(onAuthFailure).not.toHaveBeenCalled();
  });

  it("renova antes de enviar quando o access token está para vencer", async () => {
    tokenStorage.setTokens({
      token: jwt({ sub: "u1", exp: nowSec() + 10 }),
      refreshToken: "refresh-1",
      expiresIn: 10,
    });
    const fresh = jwt({ sub: "u1", exp: nowSec() + 3600 });
    const fetchFn = stubFetch((url, init) => {
      if (url.endsWith("/auth/refresh")) {
        return json(200, { token: fresh, refreshToken: "refresh-2", expiresIn: 3600 });
      }
      return authHeader(init) === `Bearer ${fresh}` ? json(200, {}) : json(401, {});
    });

    await apiClient.get("/x");

    expect(calls(fetchFn, "/auth/refresh")).toBe(1);
    expect(calls(fetchFn, "/x")).toBe(1);
  });

  it("401 em rotas /auth não tenta refresh (credencial errada no login)", async () => {
    const fetchFn = stubFetch(() => json(401, { message: "E-mail ou senha incorretos" }));

    await expect(apiClient.post("/auth/login", {})).rejects.toThrow("E-mail ou senha incorretos");
    expect(calls(fetchFn, "/auth/refresh")).toBe(0);
    expect(onAuthFailure).not.toHaveBeenCalled();
  });

  it("resposta de erro sem JSON não quebra o parse", async () => {
    stubFetch(() => new Response("<html>bad gateway</html>", { status: 502 }));

    const error = await apiClient.get("/x").catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(502);
  });

  it("resposta que não chega no prazo vira NetworkError de timeout (I20)", async () => {
    stubFetch(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
    );

    const error = await fetchWithTimeout("http://api/x", {}, 20).catch((e) => e);

    expect(error).toBeInstanceOf(NetworkError);
    expect((error as NetworkError).timedOut).toBe(true);
    expect((error as NetworkError).message).toMatch(/demorou/);
  });

  it("5xx sem mensagem mostra texto em português", async () => {
    stubFetch(() => new Response("<html>502</html>", { status: 502 }));
    await expect(apiClient.get("/x")).rejects.toThrow(/indisponível/);
  });
});
