import {
  isSameSeriesType,
  isWorkSet,
  countsForWeeklyVolume,
  normalizeSeriesType,
  sameTypeValues,
} from '../src/common/series/series-type';

/** Fase 2e, item 2: tipos novos, com os antigos aceitos na transição. */
describe('tipos de série', () => {
  it('nomes antigos viram os novos; novos passam direto', () => {
    expect(['warm-up', 'adjustment', 'working'].map(normalizeSeriesType)).toEqual(['warmup', 'adaptation', 'work']);
    expect(['warmup', 'adaptation', 'work', 'drop', 'failure'].map(normalizeSeriesType)).toEqual([
      'warmup',
      'adaptation',
      'work',
      'drop',
      'failure',
    ]);
    expect(normalizeSeriesType('outro')).toBeUndefined();
  });

  it('trabalho para as análises: work, failure e o antigo working; drop fica fora', () => {
    expect(['work', 'failure', 'working'].every(isWorkSet)).toBe(true);
    expect(['drop', 'warmup', 'warm-up', 'adaptation', 'adjustment'].some(isWorkSet)).toBe(false);
  });

  it('volume semanal conta trabalho, falha e drop', () => {
    expect(['work', 'working', 'failure', 'drop'].every(countsForWeeklyVolume)).toBe(true);
    expect(countsForWeeklyVolume('warmup')).toBe(false);
  });

  it('mesmo tipo com nome novo ou antigo', () => {
    expect(isSameSeriesType('working', 'work')).toBe(true);
    expect(isSameSeriesType('working', 'failure')).toBe(false);
    expect(sameTypeValues('working')).toEqual(['work', 'working']);
  });
});
