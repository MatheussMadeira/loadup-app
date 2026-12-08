/**
 * Garante que a infra de testes está como esperado antes de qualquer outro
 * teste confiar nela.
 */
describe('infra de testes', () => {
  it('roda em UTC (fuso do Render)', () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(0);
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toMatch(/UTC|Etc\/UTC/);
  });

  it('usa o Mongo em memória, nunca o Atlas', () => {
    expect(process.env.MONGODB_URI).toMatch(/^mongodb:\/\/127\.0\.0\.1:\d+\/loadup_test_/);
  });

  it('roda com NODE_ENV=test (o .env local não é carregado)', () => {
    expect(process.env.NODE_ENV).toBe('test');
  });
});
