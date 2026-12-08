import { tokenStorage } from "./tokenStorage";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

/** Erro de transporte: sem rede, DNS, CORS, servidor fora do ar, timeout. */
export class NetworkError extends Error {
  readonly kind = "network" as const;
  constructor(
    message = "Sem conexão com o servidor. Verifique a internet e tente de novo.",
    readonly timedOut = false,
  ) {
    super(message);
    this.name = "NetworkError";
  }
}

/**
 * Teto de espera por resposta. Generoso de propósito: o plano free do Render
 * hiberna e o primeiro acesso depois disso leva 30–50 s para acordar.
 */
export const REQUEST_TIMEOUT_MS = 30_000;

/** fetch com timeout; erros de transporte viram NetworkError em português. */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch {
    if (controller.signal.aborted) {
      throw new NetworkError("O servidor demorou a responder. Tente de novo em instantes.", true);
    }
    throw new NetworkError();
  } finally {
    clearTimeout(timer);
  }
}

/** Resposta HTTP de erro, com o status para quem precisa decidir o que fazer. */
export class ApiError extends Error {
  readonly kind = "http" as const;
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Quanto antes do vencimento o access token é renovado preventivamente. */
export const PROACTIVE_REFRESH_MS = 30_000;

/** Espera antes de reler o storage quando outra aba renovou ao mesmo tempo. */
const CONCURRENT_TAB_WAIT_MS = 600;

let inflight: Promise<boolean> | null = null;

/**
 * Troca o refresh token por um par novo em POST /auth/refresh.
 *
 * Uma chamada por vez (single-flight): vários 401 simultâneos esperam a mesma
 * renovação, porque o backend rotaciona o refresh token a cada uso e um
 * segundo envio do mesmo token seria tratado como reuso.
 *
 * - true: há tokens novos no storage.
 * - false: a sessão acabou de verdade (refresh inválido, expirado ou revogado).
 * - lança NetworkError/ApiError (5xx): falha transitória. Quem chama NÃO deve
 *   deslogar, para não perder o treino em andamento por causa do sinal.
 */
export function refreshSession(): Promise<boolean> {
  if (!inflight) {
    inflight = doRefresh().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}

async function doRefresh(): Promise<boolean> {
  const refreshToken = tokenStorage.getRefresh();
  if (!refreshToken) return false;

  const response = await fetchWithTimeout(`${API_BASE_URL}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });

  if (response.ok) {
    const body = (await safeJson(response)) as {
      token?: string;
      refreshToken?: string;
      expiresIn?: number;
    } | null;
    if (!body?.token || !body.refreshToken) return false;
    tokenStorage.setTokens({
      token: body.token,
      refreshToken: body.refreshToken,
      expiresIn: body.expiresIn,
    });
    return true;
  }

  if (response.status === 409) {
    // O token acabou de ser rotacionado por outra requisição: em geral outra
    // aba do app, que já gravou o par novo no localStorage compartilhado.
    if (tokenStorage.getRefresh() !== refreshToken) return true;
    await new Promise((r) => setTimeout(r, CONCURRENT_TAB_WAIT_MS));
    return tokenStorage.getRefresh() !== refreshToken;
  }

  if (response.status >= 500) {
    throw new ApiError(response.status, "Servidor indisponível");
  }

  return false;
}

export async function safeJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** Testes: zera o estado do single-flight entre casos. */
export function __resetAuthSessionForTests(): void {
  inflight = null;
}
