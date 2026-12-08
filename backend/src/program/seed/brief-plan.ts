import type { WorkoutExerciseInput, WorkoutSetInput } from '../../workouts/workouts.service';

/**
 * O plano do loadup-brief.md ("Contexto: metodologia e plano") no formato do
 * WorkoutsService. Nomes que existem no catálogo usam o nome de lá, para o
 * histórico e o progresso casarem; os demais viram exercícios personalizados
 * do usuário. Descanso pelo princípio 6: 2–3 min nos de força (150 s),
 * 60–90 s no resto (75 s); potência com 120 s.
 */

const STRENGTH = 150;
const POWER = 120;
const ACCESSORY = 75;

const sets = (count: number, set: WorkoutSetInput): WorkoutSetInput[] =>
  Array.from({ length: count }, () => ({ type: 'work' as const, ...set }));

const ex = (
  exercise: string,
  setList: WorkoutSetInput[],
  extra: Partial<WorkoutExerciseInput> = {},
): WorkoutExerciseInput => ({ exercise, sets: setList, ...extra });

const LOAD: Partial<WorkoutExerciseInput> = { measureType: 'load_reps' };
const CIRCUIT: Partial<WorkoutExerciseInput> = { groupId: 'C1', rounds: 3, restBetweenRoundsSec: 60, measureType: 'load_reps' };

export interface BriefWorkout {
  /** Nome livre (fase 2e) e rótulo curto. */
  name: string;
  label: string;
  /** Nome antigo (antes da 2e), para o seed de novo substituir em vez de duplicar. */
  legacyName: string;
  notes: string;
  exercises: WorkoutExerciseInput[];
}

export const BRIEF_WORKOUTS: BriefWorkout[] = [
  {
    name: 'Força inferior + puxar',
    label: 'A',
    legacyName: 'A',
    notes: 'Força inferior + puxar. Nunca na véspera do boxe mais importante da semana.',
    exercises: [
      ex('Salto na Caixa', sets(4, { reps: 3, restSec: POWER }), { muscleGroup: 'Perna', tip: 'Potência', measureType: 'bodyweight_reps' }),
      ex('Agachamento Livre', sets(4, { repsMin: 4, repsMax: 6, restSec: STRENGTH }), { tip: 'RIR 2, subir rápido', measureType: 'load_reps', isMain: true }),
      ex('Barra Fixa PegPronada', sets(4, { repsMin: 5, repsMax: 6, restSec: STRENGTH }), {
        tip: 'Com carga se passar de 10 reps',
        measureType: 'bodyweight_reps',
        isMain: true,
      }),
      ex('Agachamento Bulgaro Halteres', sets(3, { reps: 8, perSide: true, restSec: ACCESSORY }), {
        tip: '8 por perna',
        measureType: 'load_reps',
        perSide: true,
      }),
      ex('Stiff Barra', sets(3, { reps: 8, restSec: ACCESSORY }), { tip: 'RDL', measureType: 'load_reps' }),
      ex('Pallof Press', sets(3, { reps: 10, perSide: true, restSec: ACCESSORY }), {
        muscleGroup: 'Abdômen',
        tip: 'Core anti-rotação',
        measureType: 'load_reps',
        perSide: true,
      }),
      ex('Pescoço Isométrico', sets(4, { durationSec: 20, restSec: ACCESSORY }), {
        muscleGroup: 'Trapézio',
        tip: '4 direções × 20 s: uma série por direção',
        measureType: 'time',
      }),
    ],
  },
  {
    name: 'Potência + empurrar',
    label: 'B',
    legacyName: 'B',
    notes: 'Potência + empurrar.',
    exercises: [
      ex('Arremesso Rotacional de Medicine Ball', sets(4, { reps: 5, perSide: true, restSec: POWER }), {
        muscleGroup: 'Abdômen',
        tip: 'Sem bola: woodchop explosivo no cabo',
        measureType: 'load_reps',
        perSide: true,
      }),
      ex('Flexão Pliométrica', sets(3, { reps: 5, restSec: POWER }), { muscleGroup: 'Peito', measureType: 'bodyweight_reps' }),
      ex('Supino Inclinado Halteres', sets(4, { repsMin: 5, repsMax: 6, restSec: STRENGTH }), { tip: 'RIR 2', measureType: 'load_reps', isMain: true }),
      ex('Landmine Press Unilateral', sets(3, { repsMin: 6, repsMax: 8, perSide: true, restSec: ACCESSORY }), {
        muscleGroup: 'Ombros',
        tip: 'Sem landmine: desenvolvimento unilateral com halter, meio ajoelhado',
        measureType: 'load_reps',
        perSide: true,
      }),
      ex('Remada Unilateral Peg Neutra', sets(3, { repsMin: 8, repsMax: 10, restSec: ACCESSORY }), {
        measureType: 'load_reps',
        perSide: true,
      }),
      ex('Elevação Lateral Halteres', sets(3, { repsMin: 12, repsMax: 15, restSec: ACCESSORY }), {
        tip: 'Última série perto da falha',
        measureType: 'load_reps',
      }),
      ex('Face Pull', sets(3, { reps: 15, restSec: ACCESSORY }), { muscleGroup: 'Ombros', measureType: 'load_reps' }),
      ex('Manguito Rotador Externo Halteres', sets(2, { reps: 15, restSec: ACCESSORY }), {
        tip: 'Rotação externa de ombro',
        measureType: 'load_reps',
      }),
    ],
  },
  {
    name: 'Força-resistência + estética',
    label: 'C',
    legacyName: 'C',
    notes: 'Força-resistência + estética. Com notas baixas no boxe, o circuito é o primeiro a sair.',
    exercises: [
      ex('Kettlebell Swing', sets(4, { reps: 10, restSec: ACCESSORY }), {
        muscleGroup: 'Glúteo',
        tip: 'Sem kettlebell: swing com halter',
        measureType: 'load_reps',
      }),
      ex('Levantamento Terra', sets(3, { repsMin: 4, repsMax: 5, restSec: STRENGTH }), {
        tip: 'Trap bar, RIR 2–3; sem trap bar: terra convencional ou com halteres',
        measureType: 'load_reps',
        isMain: true,
      }),
      // Circuito: 3 voltas, sem descanso entre os exercícios, 60 s entre voltas.
      ...['Supino Reto Barra', 'Puxada Vertical PegPronada', 'Mesa Flexora', 'Rosca Direta Halteres', 'Tríceps Pulley Corda'].map(
        (name, i) =>
          ex(name, sets(1, { reps: [10, 10, 8, 12, 12][i], restSec: i === 4 ? 60 : 0 }), {
            ...CIRCUIT,
            ...(i === 4 && { tip: '60 s de descanso antes da próxima volta' }),
          }),
      ),
      ex('Farmer Walk', sets(3, { distanceM: 30, restSec: ACCESSORY }), {
        muscleGroup: 'Antebraço',
        measureType: 'distance',
        tip: 'Carga por mão',
      }),
      ex('Ab Wheel', sets(3, { reps: 8, restSec: ACCESSORY }), {
        muscleGroup: 'Abdômen',
        tip: 'Sem rodinha: prancha com toque no ombro',
        measureType: 'bodyweight_reps',
      }),
    ],
  },
  {
    name: 'Ombros e braços',
    label: 'D',
    legacyName: 'D',
    notes: 'Opcional: ombros e braços, 30 min. Só se sobrar dia e energia.',
    exercises: [
      ex('Desenvolvimento Halteres', sets(3, { repsMin: 8, repsMax: 10, restSec: ACCESSORY }), LOAD),
      ex('Elevação Lateral Halteres', sets(4, { repsMin: 12, repsMax: 15, restSec: ACCESSORY }), LOAD),
      ex('Crucifixo Inverso Halteres', sets(3, { reps: 15, restSec: ACCESSORY }), LOAD),
      ex('Rosca Martelo Halteres', sets(3, { repsMin: 10, repsMax: 12, restSec: ACCESSORY }), LOAD),
      ex('Tríceps Pulley Corda', sets(3, { reps: 12, restSec: ACCESSORY }), LOAD),
      ex('Flexão e Extensão de Punho', sets(2, { reps: 15, restSec: ACCESSORY }), { ...LOAD, muscleGroup: 'Antebraço' }),
    ],
  },
];

/** Fila, opcionais e regras pelos rótulos dos treinos. */
export const BRIEF_PROGRAM = {
  name: 'Boxe + força',
  rotation: ['A', 'B', 'C'],
  optional: ['D'],
  weeklySessionTarget: 3,
  /** "48 h entre A e C". */
  restRules: [{ workouts: ['A', 'C'], minHours: 48 }],
};
