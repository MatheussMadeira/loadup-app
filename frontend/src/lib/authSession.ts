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
    /** Código estável que a API manda em todo erro (ex.: ALREADY_TRAINED_TODAY). */
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Segunda tentativa quando o servidor está acordando (Render free: 30–50 s).
 * Mais longa que a primeira, para cobrir o resto do cold start.
 */
export const WAKE_RETRY_TIMEOUT_MS = 60_000;

/** Respostas típicas do proxy do Render enquanto a instância sobe. */
const WAKING_STATUSES = new Set([502, 503]);

export interface WakeUpNotifier {
  start(): void;
  end(): void;
}

let wakeUpNotifier: WakeUpNotifier = { start() {}, end() {} };

/** A UI registra aqui o aviso "acordando o servidor…". */
export function setWakeUpNotifier(notifier: WakeUpNotifier | null): void {
  wakeUpNotifier = notifier ?? { start() {}, end() {} };
}

/**
 * fetchWithTimeout com uma nova tentativa automática se a primeira der
 * timeout, 502 ou 503 e `retry` estiver ligado. Só para o que é seguro
 * repetir: GET, refresh e os envios idempotentes da fila offline. Sem rede
 * (erro que não é timeout) não repete: não adianta.
 */
export async function fetchWithWakeRetry(
  url: string,
  init: RequestInit,
  retry: boolean,
): Promise<Response> {
  try {
    const first = await fetchWithTimeout(url, init);
    if (!retry || !WAKING_STATUSES.has(first.status)) return first;
  } catch (error) {
    if (!retry || !(error instanceof NetworkError && error.timedOut)) throw error;
  }
  wakeUpNotifier.start();
  try {
    return await fetchWithTimeout(url, init, WAKE_RETRY_TIMEOUT_MS);
  } finally {
    wakeUpNotifier.end();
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
 * - lança RefreshConflictError: o servidor respondeu 409 (outra requisição
 *   já renovou) e nada novo apareceu no storage. Não é motivo para deslogar:
 *   quem chama repete com os tokens salvos.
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

  // Repetir é seguro: o servidor aceita o mesmo token por 30 s depois da troca
  // e devolve um par novo da mesma família (caso da resposta perdida).
  const response = await fetchWithWakeRetry(
    `${API_BASE_URL}/auth/refresh`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    },
    true,
  );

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
    // Outra aba (ou outra requisição) já renovou com este token; o par novo
    // dela vai para o localStorage compartilhado. Relê antes de desistir.
    if (tokenStorage.getRefresh() !== refreshToken) return true;
    await new Promise((r) => setTimeout(r, CONCURRENT_TAB_WAIT_MS));
    if (tokenStorage.getRefresh() !== refreshToken) return true;
    throw new RefreshConflictError();
  }

  if (response.status >= 500) {
    throw new ApiError(response.status, "Servidor indisponível");
  }

  return false;
}

/** 409 no refresh sem par novo no storage: transitório, nunca desloga. */
export class RefreshConflictError extends Error {
  constructor() {
    super("A sessão está sendo renovada por outra requisição. Tente de novo.");
    this.name = "RefreshConflictError";
  }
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
