import {
  API_BASE_URL,
  ApiError,
  fetchWithTimeout,
  PROACTIVE_REFRESH_MS,
  refreshSession,
  safeJson,
} from "./authSession";
import { tokenStorage } from "./tokenStorage";

export { ApiError, NetworkError } from "./authSession";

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

async function send(path: string, init: RequestInit, json: boolean): Promise<Response> {
  const headers = new Headers(init.headers);
  if (json) headers.set("Content-Type", "application/json");
  const token = tokenStorage.get();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetchWithTimeout(`${API_BASE_URL}${path}`, { ...init, headers });
}

async function request<T>(path: string, init: RequestInit, json = true): Promise<T> {
  if (!isAuthPath(path)) await refreshIfExpiring();

  let response = await send(path, init, json);

  if (response.status === 401 && !isAuthPath(path)) {
    // Uma tentativa de renovar e repetir. Se a renovação falhar por rede, o
    // erro sobe como NetworkError e o usuário continua logado.
    const refreshed = await refreshSession();
    if (!refreshed) {
      authFailureHandler();
      throw new ApiError(401, "Sessão expirada");
    }
    response = await send(path, init, json);
    if (response.status === 401) {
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
    throw new ApiError(response.status, message);
  }

  return body as T;
}

export const apiClient = {
  get<T>(path: string): Promise<T> {
    return request<T>(path, { method: "GET" });
  },

  post<T>(path: string, data?: unknown): Promise<T> {
    return request<T>(path, { method: "POST", body: JSON.stringify(data) });
  },

  patch<T>(path: string, data?: unknown): Promise<T> {
    return request<T>(path, { method: "PATCH", body: JSON.stringify(data) });
  },

  delete<T>(path: string): Promise<T> {
    return request<T>(path, { method: "DELETE" });
  },

  // Sem Content-Type: o navegador define o multipart com o boundary.
  postFile<T>(path: string, formData: FormData): Promise<T> {
    return request<T>(path, { method: "POST", body: formData }, false);
  },
};
