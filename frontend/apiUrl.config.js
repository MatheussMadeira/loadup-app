/**
 * URL da API no bundle (NEXT_PUBLIC_API_URL), decidida no build.
 *
 * Regra: o front local nunca fala com a API de produção. Só o build da Vercel
 * (VERCEL=1) usa a URL configurada como está. Fora dela (next dev, next build
 * e next start na máquina, capturas de tela), uma URL que não seja local
 * (localhost, 127.0.0.1, rede privada ou *.local, para testar no celular na
 * mesma rede) vira a API local, com um aviso no terminal.
 */
const LOCAL_API_URL = "http://localhost:3000";

function isLocalHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host === "::1" || host.endsWith(".local") || host.endsWith(".localhost")) return true;
  const ipv4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!ipv4) return false;
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

/** @returns {{ url: string, overridden: boolean }} */
function resolveApiUrl({ configured, isVercel }) {
  const value = (configured || "").trim().replace(/\/+$/, "");
  if (isVercel) return { url: value || LOCAL_API_URL, overridden: false };
  if (!value) return { url: LOCAL_API_URL, overridden: false };
  try {
    if (isLocalHost(new URL(value).hostname)) return { url: value, overridden: false };
  } catch {
    // URL inválida: cai na API local.
  }
  return { url: LOCAL_API_URL, overridden: true };
}

module.exports = { LOCAL_API_URL, isLocalHost, resolveApiUrl };
