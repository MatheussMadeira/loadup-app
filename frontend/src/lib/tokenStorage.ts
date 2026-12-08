/**
 * Tokens de sessão no localStorage.
 *
 * - loadup_token: access token (JWT, ~1h). Mantém a chave antiga para quem já
 *   estava logado.
 * - loadup_refresh_token: refresh token opaco (60 dias), trocado a cada uso
 *   em /auth/refresh (ver lib/authSession.ts).
 * - loadup_token_expires_at: quando o access token vence (ms desde epoch).
 *
 * Refresh token em localStorage é um risco aceito por enquanto, mitigado pela
 * Content-Security-Policy (M2) e pela rotação com detecção de reuso no backend.
 */
const TOKEN_KEY = "loadup_token";
const REFRESH_KEY = "loadup_refresh_token";
const EXPIRES_AT_KEY = "loadup_token_expires_at";

export interface StoredTokens {
  token: string;
  refreshToken?: string;
  /** Segundos de vida do access token, como a API devolve. */
  expiresIn?: number;
}

function storage(): Storage | null {
  if (typeof window === "undefined" || !window.localStorage) return null;
  return window.localStorage;
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split(".")[1];
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export const tokenStorage = {
  get(): string | null {
    return storage()?.getItem(TOKEN_KEY) ?? null;
  },

  getRefresh(): string | null {
    return storage()?.getItem(REFRESH_KEY) ?? null;
  },

  /** Quando o access token vence. Sem registro, usa o `exp` do próprio JWT. */
  getExpiresAt(): number | null {
    const stored = Number(storage()?.getItem(EXPIRES_AT_KEY));
    if (stored > 0) return stored;
    const token = this.get();
    const exp = token ? decodeJwtPayload(token)?.exp : null;
    return typeof exp === "number" ? exp * 1000 : null;
  },

  /** `sub` do access token: dono das séries na fila offline. */
  getUserId(): string | null {
    const token = this.get();
    const sub = token ? decodeJwtPayload(token)?.sub : null;
    return typeof sub === "string" ? sub : null;
  },

  set(token: string): void {
    this.setTokens({ token });
  },

  setTokens({ token, refreshToken, expiresIn }: StoredTokens): void {
    const s = storage();
    if (!s) return;
    s.setItem(TOKEN_KEY, token);
    if (refreshToken) s.setItem(REFRESH_KEY, refreshToken);
    if (expiresIn && expiresIn > 0) {
      s.setItem(EXPIRES_AT_KEY, String(Date.now() + expiresIn * 1000));
    } else {
      s.removeItem(EXPIRES_AT_KEY);
    }
  },

  clear(): void {
    const s = storage();
    if (!s) return;
    s.removeItem(TOKEN_KEY);
    s.removeItem(REFRESH_KEY);
    s.removeItem(EXPIRES_AT_KEY);
  },
};
