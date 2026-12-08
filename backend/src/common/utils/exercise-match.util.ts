import { Types } from 'mongoose';
import { normalizeExerciseName } from './exercise-name.util';

/** Exercício procurado nas séries: o id (se houver) e o nome normalizado. */
export interface ExerciseRef {
  id: Types.ObjectId | null;
  normalizedName: string;
}

export const exerciseRef = (id: Types.ObjectId | null, name: string): ExerciseRef => ({
  id,
  normalizedName: normalizeExerciseName(name),
});

/**
 * Fase 2: a série é deste exercício quando o exerciseId bate ou, para as que
 * ficaram sem id (nome fora do catálogo), quando o nome normalizado bate.
 * Os dois critérios valem juntos: um registro antigo sem id e um novo com id
 * do mesmo exercício caem no mesmo histórico.
 */
export function isSameExercise(
  record: { exerciseId?: Types.ObjectId | string | null; exerciseName?: string },
  ref: ExerciseRef,
): boolean {
  if (ref.id && record.exerciseId && String(record.exerciseId) === String(ref.id)) return true;
  return !!record.exerciseName && normalizeExerciseName(record.exerciseName) === ref.normalizedName;
}

/** Chave de agrupamento por exercício: o id quando existe, senão o nome normalizado. */
export function exerciseKey(record: { exerciseId?: Types.ObjectId | string | null; exerciseName: string }) {
  return record.exerciseId ? `id:${String(record.exerciseId)}` : `name:${normalizeExerciseName(record.exerciseName)}`;
}
