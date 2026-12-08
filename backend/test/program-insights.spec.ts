import { parseSaoPauloDay } from '../src/common/utils/timezone.util';
import {
  blockFor,
  buildQueue,
  cutRecommendation,
  cycleInfo,
  mainExerciseIds,
  releaseDayText,
  weekSummary,
} from '../src/program/program.insights';
import { DEFAULT_WEEKS } from '../src/program/program.logic';

const at = (day: string, time = '12:00:00') => new Date(`${day}T${time}-03:00`);

describe('fase 2e: fila, ciclo, corte e semana', () => {
  // 2026-12-07 é segunda.
  const labels = new Map([['a', 'A'], ['b', 'B'], ['c', 'C'], ['d', 'D']]);
  const rules = [{ workoutIds: ['a', 'c'], minHours: 48 }];
  const w = (id: string) => ({ id, name: `Treino ${labels.get(id)}`, label: labels.get(id)! });

  it('regra de descanso: "Liberado quinta · 48 h depois do A"', () => {
    const lastDone = new Map([['a', at('2026-12-08', '19:00:00')]]);
    const block = blockFor('c', rules, lastDone, labels, at('2026-12-09', '10:00:00'));
    expect(block!.blockedUntil.toISOString()).toBe(at('2026-12-10', '19:00:00').toISOString());
    expect(block!.reason).toBe('Liberado amanhã · 48 h depois do A');
    expect(blockFor('c', rules, lastDone, labels, at('2026-12-08', '20:00:00'))!.reason).toBe('Liberado quinta · 48 h depois do A');
    expect(blockFor('c', rules, lastDone, labels, at('2026-12-10', '08:00:00'))!.reason).toBe('Liberado hoje às 19h · 48 h depois do A');
    expect(blockFor('c', rules, lastDone, labels, at('2026-12-10', '19:00:00'))).toBeNull();
    expect(blockFor('b', rules, lastDone, labels, at('2026-12-09'))).toBeNull();
    expect(blockFor('c', [], lastDone, labels, at('2026-12-09'))).toBeNull();
  });

  it('releaseDayText usa o calendário de SP', () => {
    expect(releaseDayText(at('2026-12-12', '23:30:00'), at('2026-12-09'))).toBe('sábado');
  });

  it('fila: próximo (mesmo bloqueado), feito na semana, bloqueado, opcional e pendente', () => {
    const now = at('2026-12-09', '10:00:00');
    const lastDoneAt = new Map([
      ['a', at('2026-12-08', '19:00:00')],
      ['b', at('2026-12-02')], // semana passada
    ]);
    const queue = buildQueue({ rotation: [w('a'), w('b'), w('c')], optional: [w('d')], nextId: 'b', lastDoneAt, rules, now });
    expect(queue.map((q) => [q.label, q.state])).toEqual([['A', 'done'], ['B', 'next'], ['C', 'blocked'], ['D', 'optional']]);
    expect(queue[2].reason).toBe('Liberado amanhã · 48 h depois do A');

    const blockedNext = buildQueue({ rotation: [w('a'), w('b'), w('c')], optional: [], nextId: 'c', lastDoneAt, rules, now });
    expect(blockedNext[2]).toMatchObject({ state: 'next', reason: expect.stringContaining('48 h') });
    const fresh = buildQueue({ rotation: [w('a'), w('b')], optional: [], nextId: 'a', lastDoneAt: new Map(), rules: [], now });
    expect(fresh.map((q) => q.state)).toEqual(['next', 'pending']);
  });

  describe('ciclo', () => {
    const base = { cycleWeeks: 4, weeks: DEFAULT_WEEKS, startDate: parseSaoPauloDay('2026-11-02') };
    it('dias até o deload, semana do programa e +1 incremento no começo do ciclo 2', () => {
      const w1 = cycleInfo({ ...base, cycle: 1, week: 1, started: true, rirMin: 3, rirMax: 3, volumeMultiplier: 1, deload: false, now: at('2026-11-04') });
      expect(w1).toMatchObject({ deloadWeek: 4, daysUntilDeload: 19, incrementMain: false, weekStart: '2026-11-02' });
      const deload = cycleInfo({ ...base, cycle: 1, week: 4, started: true, rirMin: null, rirMax: null, volumeMultiplier: 0.6, deload: true, now: at('2026-11-24') });
      expect(deload.daysUntilDeload).toBe(0);
      const c2 = cycleInfo({ ...base, cycle: 2, week: 1, started: true, rirMin: 3, rirMax: 3, volumeMultiplier: 1, deload: false, now: at('2026-11-30') });
      expect(c2).toMatchObject({ incrementMain: true, daysUntilDeload: 21, weekStart: '2026-11-30' });
    });
    it('antes do início conta os dias até o início', () => {
      const before = cycleInfo({ ...base, cycle: 1, week: 1, started: false, rirMin: 3, rirMax: 3, volumeMultiplier: 1, deload: false, now: at('2026-10-31') });
      expect(before).toMatchObject({ daysUntilDeload: 23, incrementMain: false, weekStart: '2026-11-02' });
    });
    it('sem semana de deload: daysUntilDeload null', () => {
      const flat = cycleInfo({ ...base, weeks: [{ week: 1, volumeMultiplier: 1 }], cycleWeeks: 1, cycle: 3, week: 1, started: true, rirMin: null, rirMax: null, volumeMultiplier: 1, deload: false, now: at('2026-11-20') });
      expect(flat.daysUntilDeload).toBeNull();
    });
  });

  const workoutC = {
    id: 'c',
    name: 'Treino C',
    label: 'C',
    exercises: [
      { _id: 'swing', name: 'KB swing', series: [{ repsMin: 15 }] },
      { _id: 'trap', name: 'Levantamento terra trap bar', isMain: true, series: [{ repsMin: 5 }] },
      { _id: 'farmer', name: 'Farmer walk', groupId: 'g', series: [{ distanceM: 30 }] },
      { _id: 'wheel', name: 'Ab wheel', groupId: 'g', measureType: 'bodyweight_reps', series: [{ repsMin: 8 }] },
      { _id: 'curl', name: 'Rosca', series: [{ repsMin: 12 }] },
    ],
  };

  it('principais: os marcados, ou o primeiro de carga fora de circuito', () => {
    expect(mainExerciseIds(workoutC.exercises)).toEqual(['trap']);
    expect(mainExerciseIds(workoutC.exercises.map((e) => ({ ...e, isMain: undefined })))).toEqual(['swing']);
    expect(mainExerciseIds([{ _id: 'n', name: 'Pescoço', series: [{ durationSec: 20 }] }])).toEqual([]);
  });

  it('corte: 2 notas baixas → circuitos de qualquer treino; 3 → também os acessórios', () => {
    expect(cutRecommendation([6, 4], [workoutC]).action).toBeNull();
    const circuit = cutRecommendation([5, 3, 9], [workoutC]);
    expect(circuit).toMatchObject({ action: 'cut_circuit', lowStreak: 2 });
    expect(circuit.targets).toEqual([expect.objectContaining({ label: 'C', circuitExerciseIds: ['farmer', 'wheel'], accessoryExerciseIds: [] })]);
    expect(circuit.message).toBe('2 notas de boxe ≤ 5 seguidas: corte os circuitos (C)');
    const accessories = cutRecommendation([5, 3, 2], [workoutC]);
    expect(accessories.action).toBe('cut_accessories');
    expect(accessories.targets[0].accessoryExerciseIds).toEqual(['swing', 'curl']);
  });

  it('semana seg–dom: treinos, boxe, dias livres e meta', () => {
    const summary = weekSummary({
      date: at('2026-12-09'),
      now: at('2026-12-10'),
      target: 3,
      sessions: [
        { _id: 's1', date: parseSaoPauloDay('2026-12-07'), status: 'completed', workoutId: 'a', workoutName: 'Treino A' },
        { _id: 's2', date: parseSaoPauloDay('2026-12-10'), status: 'active', workoutId: 'b', workoutName: 'Treino B' },
        { _id: 's3', date: parseSaoPauloDay('2026-12-08'), status: 'skipped' },
      ],
      boxingDays: [parseSaoPauloDay('2026-12-08')],
      labels,
    });
    expect(summary).toMatchObject({ weekStart: '2026-12-07', weekEnd: '2026-12-13', target: 3, done: 1, remaining: 2, boxingDays: 1, freeDays: 4 });
    expect(summary.days.map((d) => d.weekday)).toEqual(['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']);
    expect(summary.days[0].sessions[0]).toMatchObject({ label: 'A', status: 'completed' });
    expect(summary.days[3]).toMatchObject({ today: true, future: false, free: false });
    expect(summary.days[4]).toMatchObject({ future: true, free: true });
  });
});
