import {
  deriveMeasureType,
  incrementOf,
  measureTypeOf,
  perSideOf,
} from '../src/common/exercise/measure-type';
import { workoutLabel } from '../src/workouts/workout.schema';
import { boxingLowRatingsWarning } from '../src/program/program.logic';

describe('fase 2e: medida, lado, incremento e rótulo', () => {
  it('deduz a medida das séries; na dúvida, carga × reps', () => {
    expect(deriveMeasureType([{ durationSec: 20 }, { durationSec: 20 }])).toBe('time');
    expect(deriveMeasureType([{ distanceM: 30 }])).toBe('distance');
    expect(deriveMeasureType([{ repsMin: 8 }])).toBe('load_reps');
    expect(deriveMeasureType([{ repsMin: 8 }, { durationSec: 20 }])).toBe('load_reps');
    expect(deriveMeasureType([])).toBe('load_reps');
  });

  it('usa o tipo gravado, nunca deduz peso do corpo', () => {
    expect(measureTypeOf({ measureType: 'bodyweight_reps', series: [{ repsMin: 8 }] })).toBe('bodyweight_reps');
    expect(measureTypeOf({ series: [{ repsMin: 8 }] })).toBe('load_reps');
    expect(measureTypeOf({ measureType: 'xyz', series: [{ distanceM: 5 }] })).toBe('distance');
  });

  it('perSide: o do exercício ou qualquer série unilateral', () => {
    expect(perSideOf({ perSide: false, series: [{ perSide: true }] })).toBe(false);
    expect(perSideOf({ series: [{ perSide: false }, { perSide: true }] })).toBe(true);
    expect(perSideOf({ series: [] })).toBe(false);
  });

  it('incremento padrão por medida e por nome; configurável', () => {
    expect(incrementOf({ name: 'Agachamento livre', series: [{ repsMin: 5 }] })).toBe(2.5);
    expect(incrementOf({ name: 'Remada unilateral com halter', series: [{ repsMin: 5 }] })).toBe(2);
    expect(incrementOf({ name: 'KB swing', series: [{ repsMin: 5 }] })).toBe(2);
    expect(incrementOf({ name: 'Barra fixa', measureType: 'bodyweight_reps' })).toBe(1);
    expect(incrementOf({ name: 'Farmer walk', measureType: 'distance' })).toBe(5);
    expect(incrementOf({ name: 'Isometria', measureType: 'time' })).toBe(5);
    expect(incrementOf({ name: 'Agachamento livre', increment: 5 })).toBe(5);
  });

  it('rótulo do treino: o gravado ou deduzido do nome', () => {
    expect(workoutLabel({ name: 'Treino A' })).toBe('A');
    expect(workoutLabel({ name: 'Upper 2' })).toBe('2');
    expect(workoutLabel({ name: 'Pernas' })).toBe('P');
    expect(workoutLabel({ name: 'pernas e glúteos' })).toBe('P');
    expect(workoutLabel({ name: 'Superiores', label: 'Sup' })).toBe('Sup');
    expect(workoutLabel({ name: 'A' })).toBe('A');
  });

  it('aviso de corte não amarrado ao C: cita os treinos com circuito', () => {
    expect(boxingLowRatingsWarning([4, 5], ['C'])!.message).toMatch(/corte o circuito do C$/);
    expect(boxingLowRatingsWarning([4, 5, 3], ['A', 'X'])!.message).toMatch(/circuito do A e do X e os acessórios/);
    expect(boxingLowRatingsWarning([4, 5])!.message).toMatch(/corte o circuito$/);
  });
});
