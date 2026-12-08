/**
 * Hosts dos serviços de push dos navegadores. O web-push faz um POST no
 * endpoint da subscription; sem esta lista, qualquer usuário logado faria o
 * servidor chamar uma URL arbitrária (SSRF).
 */
const ALLOWED_HOST_PATTERNS: RegExp[] = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge (Chromium), Android
  /^android\.googleapis\.com$/, // FCM legado
  /^([a-z0-9-]+\.)*push\.apple\.com$/, // Safari / iOS (web.push.apple.com)
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, // Firefox
  /^([a-z0-9-]+\.)*notify\.windows\.com$/, // WNS
];

export function isAllowedPushEndpoint(endpoint: unknown): boolean {
  if (typeof endpoint !== 'string' || endpoint.length > 1000) return false;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  if (url.port && url.port !== '443') return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return ALLOWED_HOST_PATTERNS.some((pattern) => pattern.test(host));
}

/** Para log: o endpoint é uma credencial do aparelho, só o host aparece. */
export function endpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).hostname;
  } catch {
    return 'endpoint-inválido';
  }
}
