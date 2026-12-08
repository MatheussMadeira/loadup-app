import { PlateauAnalyzer, SessionSnapshot } from '../src/plateau/plateau.analyzer';
import { deloadWeekOf } from '../src/plateau/plateau.service';

/** I18: o platô conta sessões distintas, não séries. */
describe('PlateauAnalyzer', () => {
  const analyzer = new PlateauAnalyzer();
  const day = (n: number) => new Date(Date.UTC(2026, 10, 1 + n, 3));
  const set = (dayN: number, weight: number, reps: number): SessionSnapshot => ({
    exerciseName: 'Agachamento livre',
    dayOfWeek: 'monday',
    date: day(dayN),
    weight,
    reps,
  });
  /** Uma sessão com `count` séries iguais. */
  const session = (dayN: number, weight: number, reps: number, count = 4) =>
    Array.from({ length: count }, () => set(dayN, weight, reps));

  it('4 séries iguais no mesmo treino não são platô', () => {
    const [result] = analyzer.analyze(session(0, 100, 5));
    expect(result.consecutiveCount).toBe(1);
    expect(result.isInPlateau).toBe(false);
  });

  it('3 sessões iguais em uma semana ainda não são platô', () => {
    const [result] = analyzer.analyze([...session(0, 100, 5), ...session(2, 100, 5), ...session(4, 100, 5)]);
    expect(result.consecutiveCount).toBe(3);
    expect(result.isInPlateau).toBe(false);
  });

  it('4 sessões com a mesma melhor série são platô', () => {
    const snaps = [0, 2, 4, 6].flatMap((d) => session(d, 100, 5));
    const [result] = analyzer.analyze(snaps);
    expect(result.consecutiveCount).toBe(4);
    expect(result.isInPlateau).toBe(true);
    expect(result.suggestion).toBeTruthy();
  });

  it('2 sessões iguais com 14 dias de distância são platô', () => {
    const [result] = analyzer.analyze([...session(0, 100, 5), ...session(14, 100, 5)]);
    expect(result.consecutiveCount).toBe(2);
    expect(result.isInPlateau).toBe(true);
  });

  it('a sessão vale pela melhor série: uma série mais pesada quebra a sequência', () => {
    const snaps = [
      ...session(0, 100, 5),
      ...session(2, 100, 5),
      ...session(4, 100, 5),
      // última sessão: três iguais e uma com 1 repetição a mais
      ...session(6, 100, 5, 3),
      set(6, 100, 6),
    ];
    const [result] = analyzer.analyze(snaps);
    expect(result.consecutiveCount).toBe(1);
    expect(result.isInPlateau).toBe(false);
  });

  it('séries mais leves (back-off) não mudam a melhor série da sessão', () => {
    const snaps = [0, 2, 4, 6].flatMap((d) => [...session(d, 100, 5, 2), set(d, 80, 8 + d)]);
    const [result] = analyzer.analyze(snaps);
    expect(result.consecutiveCount).toBe(4);
    expect(result.isInPlateau).toBe(true);
  });

  describe('semana de deload do programa', () => {
    const deload = (dayN: number, weight: number, reps: number, week = 'c1w4') =>
      session(dayN, weight, reps, 2).map((s) => ({ ...s, deloadWeek: week }));

    it('sessão de deload não quebra a sequência nem conta como mais uma', () => {
      // 3 iguais, deload com carga igual e menos reps, mais 1 igual: 4 sessões normais.
      const snaps = [...session(0, 100, 5), ...session(2, 100, 5), ...session(4, 100, 5), ...deload(9, 100, 3), ...session(16, 100, 5)];
      const [result] = analyzer.analyze(snaps);
      expect(result.consecutiveCount).toBe(4);
      expect(result.isInPlateau).toBe(true);
    });

    it('só deload igual não é platô', () => {
      const snaps = [...session(0, 100, 5), ...deload(7, 100, 5), ...deload(9, 100, 5), ...deload(11, 100, 5)];
      const [result] = analyzer.analyze(snaps);
      expect(result.consecutiveCount).toBe(1);
      expect(result.isInPlateau).toBe(false);
    });

    it('a semana de deload não conta nos 14 dias', () => {
      // Antes e depois do deload, 15 dias corridos; sem a semana de deload, 8.
      const snaps = [...session(0, 100, 5), ...deload(8, 100, 5), ...session(15, 100, 5)];
      const [result] = analyzer.analyze(snaps);
      expect(result.consecutiveCount).toBe(2);
      expect(result.isInPlateau).toBe(false);
    });

    it('exercício só com sessões de deload não gera resultado', () => {
      expect(analyzer.analyze(deload(0, 100, 5))).toEqual([]);
    });
  });

  it('a semana de deload vem do contexto do programa gravado na sessão', () => {
    expect(deloadWeekOf({ program: { deload: true, cycle: 2, week: 4 } })).toBe('c2w4');
    expect(deloadWeekOf({ program: { deload: false, cycle: 2, week: 3 } })).toBeUndefined();
    expect(deloadWeekOf({})).toBeUndefined();
  });
});
