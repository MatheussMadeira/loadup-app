/**
 * Limite simples por chave em janela fixa, em memória. Na Vercel cada
 * instância tem o seu contador: serve para conter um navegador em loop, não
 * como limite global.
 */
export function createFixedWindowLimiter(limit: number, windowMs: number, now: () => number = Date.now) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return function allow(key: string): boolean {
    const t = now();
    // Limpeza preguiçosa para o mapa não crescer sem limite.
    if (hits.size > 5000) {
      hits.forEach((v, k) => {
        if (v.resetAt <= t) hits.delete(k);
      });
    }
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      hits.set(key, { count: 1, resetAt: t + windowMs });
      return true;
    }
    entry.count += 1;
    return entry.count <= limit;
  };
}
