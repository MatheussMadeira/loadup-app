import { parseSaoPauloDay } from '../src/common/utils/timezone.util';
import {
  boxingLowRatingsWarning,
  DEFAULT_WEEKS,
  isDeload,
  minGapWarnings,
  nextInRotation,
  programStarted,
  scaleExercises,
  trainingPosition,
  weekPlan,
} from '../src/program/program.logic';
import { programLabel } from '../src/program/program.service';
import { PlateauAnalyzer } from '../src/plateau/plateau.analyzer';

describe('lógica do modo programa', () => {
  const start = parseSaoPauloDay('2026-11-02');
  const at = (day: string, time = '12:00:00') => new Date(`${day}T${time}-03:00`);

  describe('trainingPosition (semana pelos treinos, não pelos dias)', () => {
    it('a semana só vira quando a volta da fila (A, B, C) fecha', () => {
      expect(trainingPosition(0, 3, 4)).toEqual({ cycle: 1, week: 1, weekSessionsDone: 0, weekSessions: 3 });
      expect(trainingPosition(2, 3, 4)).toMatchObject({ cycle: 1, week: 1, weekSessionsDone: 2 });
      expect(trainingPosition(3, 3, 4)).toMatchObject({ cycle: 1, week: 2, weekSessionsDone: 0 });
      expect(trainingPosition(11, 3, 4)).toMatchObject({ cycle: 1, week: 4, weekSessionsDone: 2 });
      expect(trainingPosition(12, 3, 4)).toMatchObject({ cycle: 2, week: 1 });
      expect(trainingPosition(20, 3, 4)).toMatchObject({ cycle: 2, week: 3, weekSessionsDone: 2 });
    });

    it('fila vazia ou contagem estranha não quebra', () => {
      expect(trainingPosition(5, 0, 4)).toMatchObject({ cycle: 2, week: 2, weekSessions: 1 });
      expect(trainingPosition(-3, 3, 4)).toMatchObject({ cycle: 1, week: 1, weekSessionsDone: 0 });
    });

    it('começou: dia de início no calendário de SP', () => {
      expect(programStarted(start, at('2026-10-30'))).toBe(false);
      expect(programStarted(start, at('2026-11-02', '00:30:00'))).toBe(true);
    });
  });

  it('o plano padrão tem RIR 3, 2, 1–2 e deload de 0,6 na semana 4', () => {
    expect(DEFAULT_WEEKS.map((w) => [w.rirMin, w.rirMax, w.volumeMultiplier])).toEqual([
      [3, 3, 1],
      [2, 2, 1],
      [1, 2, 1],
      [null, null, 0.6],
    ]);
    expect(isDeload(weekPlan(DEFAULT_WEEKS, 4))).toBe(true);
    expect(isDeload(weekPlan(DEFAULT_WEEKS, 3))).toBe(false);
    expect(weekPlan(DEFAULT_WEEKS, 9)).toEqual({ week: 9, rirMin: null, rirMax: null, volumeMultiplier: 1 });
  });

  it('rótulo: "ciclo 2 · semana 3 · RIR 1–2", RIR único e deload', () => {
    expect(programLabel({ cycle: 2, week: 3, rirMin: 1, rirMax: 2, deload: false })).toBe('ciclo 2 · semana 3 · RIR 1–2');
    expect(programLabel({ cycle: 1, week: 1, rirMin: 3, rirMax: 3, deload: false })).toBe('ciclo 1 · semana 1 · RIR 3');
    expect(programLabel({ cycle: 1, week: 4, rirMin: null, rirMax: null, deload: true })).toBe('ciclo 1 · semana 4 · deload');
  });

  it('fila: A → B → C → A, começando pelo primeiro', () => {
    const rotation = ['A', 'B', 'C'];
    expect(nextInRotation(rotation, null)).toBe('A');
    expect(nextInRotation(rotation, 'A')).toBe('B');
    expect(nextInRotation(rotation, 'C')).toBe('A');
    expect(nextInRotation(rotation, 'D')).toBe('A');
    expect(nextInRotation([], null)).toBeNull();
  });

  describe('scaleExercises (deload)', () => {
    const series = (types: string[]) => types.map((type, i) => ({ type, order: i + 1, repsMin: 5, repsMax: 5 }));
    const ex = (types: string[], extra = {}) => ({
      _id: 'x',
      name: 'X',
      muscleGroup: 'Y',
      order: 1,
      database: true,
      series: series(types),
      ...extra,
    });

    it('fica com ceil(séries de trabalho × 0,6), mantendo aquecimento e a ordem original', () => {
      const [out] = scaleExercises([ex(['warm-up', 'working', 'working', 'working', 'working'])] as any, 0.6);
      expect(out.series.map((s: any) => [s.type, s.order])).toEqual([
        ['warm-up', 1],
        ['working', 2],
        ['working', 3],
        ['working', 4],
      ]);
      expect(out).toMatchObject({ plannedWorkingSets: 3, originalWorkingSets: 4 });
    });

    it('3 → 2 séries, 2 → 2 séries, 1 → 1 série; circuito de 3 voltas → 2', () => {
      const counts = [3, 2, 1].map(
        (n) => scaleExercises([ex(Array(n).fill('working'))] as any, 0.6)[0].series.length,
      );
      expect(counts).toEqual([2, 2, 1]);
      const [circuit] = scaleExercises([ex(['working'], { rounds: 3, groupId: 'c' })] as any, 0.6);
      expect(circuit).toMatchObject({ rounds: 2, originalRounds: 3 });
    });

    it('fora do deload não mexe em nada', () => {
      const input = ex(['warm-up', 'working', 'working'], { rounds: 3 });
      const [out] = scaleExercises([input] as any, 1);
      expect(out.series).toHaveLength(3);
      expect(out.rounds).toBe(3);
    });
  });

  it('notas de boxe ≤ 5: 2 seguidas cortam o circuito, 3 cortam também os acessórios', () => {
    expect(boxingLowRatingsWarning([5, 6, 2])).toBeNull();
    expect(boxingLowRatingsWarning([4, 5, 8])).toMatchObject({ code: 'boxing_low_ratings', level: 1, count: 2 });
    expect(boxingLowRatingsWarning([3, 5, 2, 9])).toMatchObject({ level: 2, count: 3 });
    expect(boxingLowRatingsWarning([6, 4, 4])).toBeNull();
    expect(boxingLowRatingsWarning([])).toBeNull();
  });

  it('intervalo mínimo entre A e C', () => {
    const now = new Date('2026-12-08T18:00:00Z');
    const rules = [{ workoutIds: ['A', 'C'], minHours: 48 }];
    const names = new Map([['A', 'Treino A'], ['C', 'Treino C']]);
    const done = new Map([['A', new Date('2026-12-07T18:00:00Z')]]);
    expect(minGapWarnings('C', rules, done, names, now)).toEqual([
      expect.objectContaining({ code: 'min_gap', otherWorkoutName: 'Treino A', hoursSince: 24, minHours: 48 }),
    ]);
    expect(minGapWarnings('B', rules, done, names, now)).toEqual([]);
    const old = new Map([['A', new Date('2026-12-06T17:00:00Z')]]);
    expect(minGapWarnings('C', rules, old, names, now)).toEqual([]);
  });

  it('platô agrupa pelo exerciseId: nomes diferentes do mesmo exercício viram um só', () => {
    const analyzer = new PlateauAnalyzer();
    const day = (d: number) => new Date(Date.UTC(2026, 10, d));
    const snaps = [1, 8, 15, 22].map((d, i) => ({
      key: 'id:abc',
      exerciseName: i === 3 ? 'Supino Reto Barra' : 'supino reto barra',
      dayOfWeek: 'monday',
      date: day(d),
      weight: 80,
      reps: 5,
    }));
    const [result, ...rest] = analyzer.analyze(snaps);
    expect(rest).toHaveLength(0);
    expect(result).toMatchObject({ exerciseName: 'Supino Reto Barra', consecutiveCount: 4, isInPlateau: true });
  });
});
