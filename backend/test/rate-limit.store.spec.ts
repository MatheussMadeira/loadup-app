import { RateLimitStore } from '../src/common/rate-limit/rate-limit.store';

/** I4: janela fixa por chave, com relógio controlado. */
describe('I4 RateLimitStore', () => {
  let now: number;
  let store: RateLimitStore;

  beforeEach(() => {
    now = 1_000_000;
    store = new RateLimitStore(() => now);
  });

  it('libera até o limite e bloqueia a partir do seguinte', () => {
    for (let i = 0; i < 3; i++) expect(store.hit('k', 3, 60_000).allowed).toBe(true);
    const blocked = store.hit('k', 3, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBe(60);
  });

  it('conta chaves separadamente', () => {
    for (let i = 0; i < 3; i++) store.hit('a', 3, 60_000);
    expect(store.hit('a', 3, 60_000).allowed).toBe(false);
    expect(store.hit('b', 3, 60_000).allowed).toBe(true);
  });

  it('reabre a janela depois que ela expira', () => {
    for (let i = 0; i < 4; i++) store.hit('k', 3, 60_000);
    now += 30_000;
    expect(store.hit('k', 3, 60_000).retryAfterSec).toBe(30);
    now += 30_000;
    expect(store.hit('k', 3, 60_000).allowed).toBe(true);
  });

  it('descarta janelas vencidas quando o mapa cresce', () => {
    const small = new RateLimitStore(() => now, 5);
    for (let i = 0; i < 5; i++) small.hit(`k${i}`, 1, 1_000);
    now += 2_000;
    small.hit('novo', 1, 1_000);
    expect(small.size()).toBe(1);
  });
});
