/**
 * Contador de tentativas em janela fixa, em memória.
 *
 * Suficiente para uma instância só (Render free). Com mais de uma instância,
 * cada uma conta separado e o limite efetivo multiplica: aí o contador
 * precisa ir para o Mongo ou um Redis.
 */
export interface RateLimitResult {
  allowed: boolean;
  /** Segundos até a janela atual acabar. */
  retryAfterSec: number;
}

interface Window {
  count: number;
  resetAt: number;
}

export class RateLimitStore {
  private readonly windows = new Map<string, Window>();

  constructor(
    private readonly now: () => number = Date.now,
    /** Acima disso, janelas vencidas são descartadas para o mapa não crescer sem fim. */
    private readonly sweepThreshold = 10_000,
  ) {}

  hit(key: string, limit: number, windowMs: number): RateLimitResult {
    const t = this.now();
    let window = this.windows.get(key);
    if (!window || window.resetAt <= t) {
      if (this.windows.size >= this.sweepThreshold) this.sweep(t);
      window = { count: 0, resetAt: t + windowMs };
      this.windows.set(key, window);
    }
    window.count += 1;
    return {
      allowed: window.count <= limit,
      retryAfterSec: Math.max(1, Math.ceil((window.resetAt - t) / 1000)),
    };
  }

  size(): number {
    return this.windows.size;
  }

  private sweep(t: number) {
    for (const [key, window] of this.windows) {
      if (window.resetAt <= t) this.windows.delete(key);
    }
  }
}
