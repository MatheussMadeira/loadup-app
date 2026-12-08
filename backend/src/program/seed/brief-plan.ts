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
  Array.from({ length: count }, () => ({ type: 'working' as const, ...set }));

const ex = (
  exercise: string,
  setList: WorkoutSetInput[],
  extra: Partial<WorkoutExerciseInput> = {},
): WorkoutExerciseInput => ({ exercise, sets: setList, ...extra });

export interface BriefWorkout {
  name: string;
  notes: string;
  exercises: WorkoutExerciseInput[];
}

export const BRIEF_WORKOUTS: BriefWorkout[] = [
  {
    name: 'A',
    notes: 'Força inferior + puxar. Nunca na véspera do boxe mais importante da semana.',
    exercises: [
      ex('Salto na Caixa', sets(4, { reps: 3, restSec: POWER }), { muscleGroup: 'Perna', tip: 'Potência' }),
      ex('Agachamento Livre', sets(4, { repsMin: 4, repsMax: 6, restSec: STRENGTH }), { tip: 'RIR 2, subir rápido' }),
      ex('Barra Fixa PegPronada', sets(4, { repsMin: 5, repsMax: 6, restSec: STRENGTH }), {
        tip: 'Com carga se passar de 10 reps',
      }),
      ex('Agachamento Bulgaro Halteres', sets(3, { reps: 8, perSide: true, restSec: ACCESSORY }), {
        tip: '8 por perna',
      }),
      ex('Stiff Barra', sets(3, { reps: 8, restSec: ACCESSORY }), { tip: 'RDL' }),
      ex('Pallof Press', sets(3, { reps: 10, perSide: true, restSec: ACCESSORY }), {
        muscleGroup: 'Abdômen',
        tip: 'Core anti-rotação',
      }),
      ex('Pescoço Isométrico', sets(2, { durationSec: 20, restSec: ACCESSORY }), {
        muscleGroup: 'Trapézio',
        tip: '4 direções',
      }),
    ],
  },
  {
    name: 'B',
    notes: 'Potência + empurrar.',
    exercises: [
      ex('Arremesso Rotacional de Medicine Ball', sets(4, { reps: 5, perSide: true, restSec: POWER }), {
        muscleGroup: 'Abdômen',
        tip: 'Sem bola: woodchop explosivo no cabo',
      }),
      ex('Flexão Pliométrica', sets(3, { reps: 5, restSec: POWER }), { muscleGroup: 'Peito' }),
      ex('Supino Inclinado Halteres', sets(4, { repsMin: 5, repsMax: 6, restSec: STRENGTH }), { tip: 'RIR 2' }),
      ex('Landmine Press Unilateral', sets(3, { repsMin: 6, repsMax: 8, perSide: true, restSec: ACCESSORY }), {
        muscleGroup: 'Ombros',
        tip: 'Sem landmine: desenvolvimento unilateral com halter, meio ajoelhado',
      }),
      ex('Remada Unilateral Peg Neutra', sets(3, { repsMin: 8, repsMax: 10, restSec: ACCESSORY })),
      ex('Elevação Lateral Halteres', sets(3, { repsMin: 12, repsMax: 15, restSec: ACCESSORY }), {
        tip: 'Última série perto da falha',
      }),
      ex('Face Pull', sets(3, { reps: 15, restSec: ACCESSORY }), { muscleGroup: 'Ombros' }),
      ex('Manguito Rotador Externo Halteres', sets(2, { reps: 15, restSec: ACCESSORY }), {
        tip: 'Rotação externa de ombro',
      }),
    ],
  },
  {
    name: 'C',
    notes: 'Força-resistência + estética. Com notas baixas no boxe, o circuito é o primeiro a sair.',
    exercises: [
      ex('Kettlebell Swing', sets(4, { reps: 10, restSec: ACCESSORY }), {
        muscleGroup: 'Glúteo',
        tip: 'Sem kettlebell: swing com halter',
      }),
      ex('Levantamento Terra', sets(3, { repsMin: 4, repsMax: 5, restSec: STRENGTH }), {
        tip: 'Trap bar, RIR 2–3; sem trap bar: terra convencional ou com halteres',
      }),
      // Circuito: 3 voltas, sem descanso entre os exercícios, 60 s entre voltas.
      ex('Supino Reto Barra', sets(1, { reps: 10, restSec: 0 }), { groupId: 'C1', rounds: 3 }),
      ex('Puxada Vertical PegPronada', sets(1, { reps: 10, restSec: 0 }), { groupId: 'C1', rounds: 3 }),
      ex('Mesa Flexora', sets(1, { reps: 8, restSec: 0 }), { groupId: 'C1', rounds: 3 }),
      ex('Rosca Direta Halteres', sets(1, { reps: 12, restSec: 0 }), { groupId: 'C1', rounds: 3 }),
      ex('Tríceps Pulley Corda', sets(1, { reps: 12, restSec: 60 }), {
        groupId: 'C1',
        rounds: 3,
        tip: '60 s de descanso antes da próxima volta',
      }),
      ex('Farmer Walk', sets(3, { distanceM: 30, restSec: ACCESSORY }), { muscleGroup: 'Antebraço' }),
      ex('Ab Wheel', sets(3, { reps: 8, restSec: ACCESSORY }), {
        muscleGroup: 'Abdômen',
        tip: 'Sem rodinha: prancha com toque no ombro',
      }),
    ],
  },
  {
    name: 'D',
    notes: 'Opcional: ombros e braços, 30 min. Só se sobrar dia e energia.',
    exercises: [
      ex('Desenvolvimento Halteres', sets(3, { repsMin: 8, repsMax: 10, restSec: ACCESSORY })),
      ex('Elevação Lateral Halteres', sets(4, { repsMin: 12, repsMax: 15, restSec: ACCESSORY })),
      ex('Crucifixo Inverso Halteres', sets(3, { reps: 15, restSec: ACCESSORY })),
      ex('Rosca Martelo Halteres', sets(3, { repsMin: 10, repsMax: 12, restSec: ACCESSORY })),
      ex('Tríceps Pulley Corda', sets(3, { reps: 12, restSec: ACCESSORY })),
      ex('Flexão e Extensão de Punho', sets(2, { reps: 15, restSec: ACCESSORY }), { muscleGroup: 'Antebraço' }),
    ],
  },
];

export const BRIEF_PROGRAM = {
  name: 'Boxe + força',
  rotation: ['A', 'B', 'C'],
  optional: ['D'],
  /** "48 h entre A e C". */
  restRules: [{ workouts: ['A', 'C'], minHours: 48 }],
};
