/**
 * Content-Security-Policy do front (M2).
 *
 * Por que importa: o refresh token (60 dias) fica no localStorage. Um script
 * injetado conseguiria lê-lo; a CSP é a camada que impede esse script de rodar
 * (script-src com nonce) e de mandar o token para fora (connect-src).
 *
 * O que o app carrega de fora, levantado no código:
 * - scripts: só os do próprio Next (com nonce; 'strict-dynamic' libera os
 *   chunks que eles carregam). Nenhum script de terceiros.
 * - fontes: next/font/google baixa no build e serve do próprio site.
 * - vídeos dos exercícios: são links para o YouTube (abrem fora do app); só a
 *   miniatura vem de img.youtube.com.
 * - imagens locais: data: (foto escolhida no compartilhamento) e blob:
 *   (imagem gerada pelo /api/share e CSV exportado).
 * - rede: a API (NEXT_PUBLIC_API_URL, no Render) e o próprio site (/api/share,
 *   /backend-api quando há proxy).
 * - push: o navegador fala direto com o serviço de push; não passa pela CSP.
 *   O service worker é /sw.js, do próprio site.
 * - estilos: styled-components injeta <style> e o React usa style={{}}; por
 *   isso style-src precisa de 'unsafe-inline' (risco bem menor que script).
 */

export interface CspOptions {
  nonce: string;
  /** Origem da API (ex.: https://loadup-app-4aev.onrender.com). */
  apiOrigin?: string | null;
  /** next dev precisa de eval e do websocket do hot reload. */
  dev?: boolean;
  /** Para onde o navegador manda as violações. */
  reportUri?: string;
}

export const CSP_REPORT_PATH = "/api/csp-report";

/** Só a origem (protocolo + host + porta) de uma URL; null se inválida. */
export function originOf(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function buildCsp({ nonce, apiOrigin, dev = false, reportUri = CSP_REPORT_PATH }: CspOptions): string {
  const connect = ["'self'"];
  if (apiOrigin) connect.push(apiOrigin);
  if (dev) connect.push("ws:", "wss:");

  const script = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"];
  if (dev) script.push("'unsafe-eval'");

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": script,
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", "https://img.youtube.com"],
    "font-src": ["'self'", "data:"],
    "connect-src": connect,
    "media-src": ["'self'", "blob:"],
    "worker-src": ["'self'"],
    "manifest-src": ["'self'"],
    "frame-src": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "report-uri": [reportUri],
    "report-to": ["csp"],
  };

  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}

/**
 * Report-Only enquanto o usuário testa; trocar para "Content-Security-Policy"
 * depois do OK (CSP_ENFORCE=true no ambiente, sem mexer em código).
 */
export function cspHeaderName(enforce: boolean): string {
  return enforce ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only";
}
