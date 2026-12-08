import {
  API_BASE_URL,
  ApiError,
  fetchWithWakeRetry,
  PROACTIVE_REFRESH_MS,
  RefreshConflictError,
  refreshSession,
  safeJson,
} from "./authSession";
import { legacySeriesTypes } from "./seriesTypeCompat";
import { tokenStorage } from "./tokenStorage";

export { ApiError, NetworkError, setWakeUpNotifier } from "./authSession";

type AuthFailureHandler = () => void;

/**
 * Chamado quando a sessão acabou de verdade (o refresh foi recusado).
 * Limpa só os tokens: a fila offline de séries (lib/recordQueue) fica no
 * IndexedDB e é enviada assim que o mesmo usuário entrar de novo.
 */
const defaultAuthFailureHandler: AuthFailureHandler = () => {
  tokenStorage.clear();
  if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
    window.location.href = "/login?expired=1";
  }
};

let authFailureHandler: AuthFailureHandler = defaultAuthFailureHandler;

export function setAuthFailureHandler(handler: AuthFailureHandler | null): void {
  authFailureHandler = handler ?? defaultAuthFailureHandler;
}

function isAuthPath(path: string): boolean {
  return path.startsWith("/auth/");
}

/**
 * Renova antes de mandar a requisição se o access token vence em menos de
 * PROACTIVE_REFRESH_MS. Falha de rede aqui não impede a requisição: ela segue
 * com o token atual e o tratamento de 401 decide depois.
 */
async function refreshIfExpiring(): Promise<void> {
  const expiresAt = tokenStorage.getExpiresAt();
  if (!expiresAt || !tokenStorage.getRefresh()) return;
  if (expiresAt - Date.now() > PROACTIVE_REFRESH_MS) return;
  try {
    const ok = await refreshSession();
    if (!ok) authFailureHandler();
  } catch {
    // transitório: tenta com o token atual
  }
}

interface RequestOptions {
  json?: boolean;
  /**
   * Repetir uma vez se o servidor estiver acordando (timeout, 502, 503).
   * Padrão: só GET. Mutações só com `idempotent: true` (fila offline).
   */
  retry?: boolean;
  /** Tipos de série como a API manda (warmup, work, drop...): o editor de treinos usa. */
  raw?: boolean;
}

async function send(path: string, init: RequestInit, json: boolean, retry: boolean): Promise<Response> {
  const headers = new Headers(init.headers);
  if (json) headers.set("Content-Type", "application/json");
  const token = tokenStorage.get();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetchWithWakeRetry(`${API_BASE_URL}${path}`, { ...init, headers }, retry);
}

async function request<T>(path: string, init: RequestInit, options: RequestOptions = {}): Promise<T> {
  const json = options.json ?? true;
  const retry = options.retry ?? init.method === "GET";
  if (!isAuthPath(path)) await refreshIfExpiring();

  let response = await send(path, init, json, retry);

  if (response.status === 401 && !isAuthPath(path)) {
    // Uma tentativa de renovar e repetir. Se a renovação falhar por rede, o
    // erro sobe como NetworkError e o usuário continua logado.
    let refreshed: boolean;
    let conflict = false;
    try {
      refreshed = await refreshSession();
    } catch (error) {
      // 409: outra requisição renovou. Repete com o que estiver salvo, sem
      // deslogar; se ainda der 401, falha só esta requisição.
      if (!(error instanceof RefreshConflictError)) throw error;
      refreshed = true;
      conflict = true;
    }
    if (!refreshed) {
      authFailureHandler();
      throw new ApiError(401, "Sessão expirada");
    }
    response = await send(path, init, json, retry);
    if (response.status === 401) {
      if (conflict) throw new ApiError(401, new RefreshConflictError().message);
      authFailureHandler();
      throw new ApiError(401, "Sessão expirada");
    }
  }

  if (response.status === 204) {
    return undefined as unknown as T;
  }

  const body = await safeJson(response);

  if (!response.ok) {
    const message =
      body !== null &&
      typeof body === "object" &&
      "message" in body &&
      typeof (body as Record<string, unknown>).message === "string"
        ? (body as { message: string }).message
        : response.status >= 500
          ? "O servidor está indisponível no momento. Tente de novo em instantes."
          : "Erro inesperado";
    const code =
      body !== null &&
      typeof body === "object" &&
      typeof (body as Record<string, unknown>).code === "string"
        ? ((body as Record<string, unknown>).code as string)
        : undefined;
    throw new ApiError(response.status, message, code);
  }

  // Tipos de série novos da API (fase 2e) com os nomes que as telas conhecem.
  return (options.raw ? body : legacySeriesTypes(body)) as T;
}

/**
 * Mesmo cliente sem a conversão para os tipos de série antigos. O editor de
 * treinos precisa dos tipos reais (drop e até a falha não podem virar
 * "trabalho" ao salvar de volta).
 */
export const rawApiClient = {
  get<T>(path: string): Promise<T> {
    return request<T>(path, { method: "GET" }, { raw: true });
  },
  post<T>(path: string, data?: unknown): Promise<T> {
    return request<T>(path, { method: "POST", body: JSON.stringify(data ?? {}) }, { raw: true, retry: false });
  },
  patch<T>(path: string, data?: unknown): Promise<T> {
    return request<T>(path, { method: "PATCH", body: JSON.stringify(data ?? {}) }, { raw: true, retry: false });
  },
  delete<T>(path: string): Promise<T> {
    return request<T>(path, { method: "DELETE" }, { raw: true, retry: false });
  },
};

export const apiClient = {
  get<T>(path: string): Promise<T> {
    return request<T>(path, { method: "GET" });
  },

  /** `idempotent`: repetir é seguro (ex.: série com clientId); liga o retry de cold start. */
  post<T>(path: string, data?: unknown, opts: { idempotent?: boolean } = {}): Promise<T> {
    return request<T>(path, { method: "POST", body: JSON.stringify(data) }, { retry: !!opts.idempotent });
  },

  patch<T>(path: string, data?: unknown, opts: { idempotent?: boolean } = {}): Promise<T> {
    return request<T>(path, { method: "PATCH", body: JSON.stringify(data) }, { retry: !!opts.idempotent });
  },

  delete<T>(path: string): Promise<T> {
    return request<T>(path, { method: "DELETE" });
  },

  put<T>(path: string, data?: unknown): Promise<T> {
    return request<T>(path, { method: "PUT", body: JSON.stringify(data) });
  },

  // Sem Content-Type: o navegador define o multipart com o boundary.
  postFile<T>(path: string, formData: FormData): Promise<T> {
    return request<T>(path, { method: "POST", body: formData }, { json: false, retry: false });
  },
};
