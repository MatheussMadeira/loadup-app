import { estimateE1rm, weeklySetsStatus, weeklySetWeight, sessionCycleLabel } from '../src/progression/progress.logic';
import { suggestNext, SuggestionInput } from '../src/progression/suggestion.logic';

describe('fase 2e: e1RM e volume semanal', () => {
  it('Epley ajustado pelo RIR até reps+RIR 12; sem RIR, Epley simples até 10 reps', () => {
    expect(estimateE1rm(100, 5, 2)).toBe(123.3); // 100 × (1 + 7/30)
    expect(estimateE1rm(100, 10, 2)).toBe(140);
    expect(estimateE1rm(100, 10, 3)).toBeNull();
    expect(estimateE1rm(100, 10)).toBe(133.3);
    expect(estimateE1rm(100, 11)).toBeNull();
    expect(estimateE1rm(0, 5)).toBeNull();
    expect(estimateE1rm(undefined, 5)).toBeNull();
  });

  it('meia série por lado, faixa 10–12 e rótulo do ciclo', () => {
    expect(weeklySetWeight({ side: 'left' })).toBe(0.5);
    expect(weeklySetWeight({})).toBe(1);
    expect([9.5, 10, 12, 12.5].map(weeklySetsStatus)).toEqual(['below', 'within', 'within', 'above']);
    expect(sessionCycleLabel({ cycle: 2, week: 4, deload: true })).toBe('ciclo 2 · semana 4 · deload');
    expect(sessionCycleLabel(null)).toBeNull();
  });
});

describe('fase 2e: sugestão de carga', () => {
  const work = (order: number, weight: number, reps: number, rirActual?: number) => ({ seriesType: 'work', seriesOrder: order, weight, repsCompleted: reps, ...(rirActual !== undefined && { rirActual }) });
  const range = new Map([[2, 6], [3, 6], [4, 6]]);
  const input = (over: Partial<SuggestionInput> = {}): SuggestionInput => ({
    measureType: 'load_reps',
    increment: 2,
    isMain: false,
    repsMaxByOrder: range,
    lastSession: {
      date: new Date(),
      records: [{ seriesType: 'warmup', seriesOrder: 1, weight: 10, repsCompleted: 10 }, work(2, 24, 6, 2), work(3, 24, 6), work(4, 24, 6, 3)],
      program: { cycle: 1, rirMin: 2, deload: false },
    },
    current: { cycle: 1, deload: false, incrementMain: false },
    ...over,
  });

  it('topo da faixa no RIR alvo → sobe 1 incremento', () => {
    const s = suggestNext(input());
    expect(s).toMatchObject({ action: 'increase', next: { weight: 26 }, unit: 'kg' });
    expect(s.text).toBe('Última vez: 24 kg × 6 · subir para 26');
  });

  it('uma série abaixo do topo ou RIR feito abaixo do alvo → mantém', () => {
    const short = input();
    short.lastSession!.records[3] = work(3, 24, 5);
    expect(suggestNext(short)).toMatchObject({ action: 'keep', text: 'Última vez: 24 kg × 6 · manter 24' });
    const hard = input();
    hard.lastSession!.records[1] = work(2, 24, 6, 1);
    expect(suggestNext(hard).action).toBe('keep');
  });

  it('deload agora: mesma carga; depois do deload: repete', () => {
    expect(suggestNext(input({ current: { cycle: 1, deload: true, incrementMain: false } }))).toMatchObject({ action: 'deload', next: { weight: 24 } });
    const afterDeload = input();
    afterDeload.lastSession!.program = { cycle: 1, rirMin: null, deload: true };
    expect(suggestNext(afterDeload).action).toBe('keep');
  });

  it('começo de ciclo: principal sobe 1 incremento mesmo sem bater o topo', () => {
    const s = input({ isMain: true, increment: 2.5, current: { cycle: 2, deload: false, incrementMain: true } });
    s.lastSession!.records[3] = work(3, 24, 4);
    s.lastSession!.program = { cycle: 1, rirMin: null, deload: true };
    expect(suggestNext(s)).toMatchObject({ action: 'cycle_increase', next: { weight: 26.5 }, text: 'Última vez: 24 kg × 6 · subir para 26,5' });
    expect(suggestNext({ ...s, isMain: false }).action).toBe('keep');
  });

  it('peso do corpo sobe 1 rep; distância 5 m; sem histórico', () => {
    const bw = input({ measureType: 'bodyweight_reps', increment: 1, repsMaxByOrder: new Map([[1, 8]]) });
    bw.lastSession!.records = [{ seriesType: 'work', seriesOrder: 1, weight: 0, repsCompleted: 8 }];
    expect(suggestNext(bw)).toMatchObject({ action: 'increase', unit: 'rep', text: 'Última vez: 8 reps · subir para 9 reps' });
    const dist = input({ measureType: 'distance', increment: 5, repsMaxByOrder: new Map() });
    dist.lastSession!.records = [{ seriesType: 'work', seriesOrder: 1, weight: 24, distanceM: 30 }];
    expect(suggestNext(dist)).toMatchObject({ action: 'keep', text: 'Última vez: 30 m com 24 kg · manter 30 m' });
    expect(suggestNext(input({ lastSession: null }))).toMatchObject({ action: 'no_history', text: null });
  });
});
