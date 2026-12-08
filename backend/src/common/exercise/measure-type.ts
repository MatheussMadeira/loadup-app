/**
 * Como um exercício é medido (fase 2e). Campo opcional no exercício: quando
 * falta (dados antigos), é deduzido das séries. Na dúvida, carga × reps:
 * peso do corpo só vem do seed ou de uma edição explícita.
 */
export const MEASURE_TYPES = ['load_reps', 'bodyweight_reps', 'time', 'distance'] as const;
export type MeasureType = (typeof MEASURE_TYPES)[number];

interface SeriesLike {
  repsMin?: number;
  reps?: number;
  durationSec?: number;
  distanceM?: number;
  perSide?: boolean;
}

interface ExerciseLike {
  name?: string;
  measureType?: string | null;
  perSide?: boolean | null;
  increment?: number | null;
  series?: SeriesLike[];
}

const hasReps = (s: SeriesLike) => s.repsMin !== undefined || s.reps !== undefined;

/** Deduz das séries: só tempo → time; só distância → distance; senão load_reps. */
export function deriveMeasureType(series: SeriesLike[] = []): MeasureType {
  if (series.length && series.every((s) => s.durationSec !== undefined && !hasReps(s))) return 'time';
  if (series.length && series.every((s) => s.distanceM !== undefined && !hasReps(s))) return 'distance';
  return 'load_reps';
}

export function isMeasureType(value: unknown): value is MeasureType {
  return typeof value === 'string' && (MEASURE_TYPES as readonly string[]).includes(value);
}

/** O tipo gravado ou o deduzido das séries. */
export function measureTypeOf(exercise: ExerciseLike): MeasureType {
  return isMeasureType(exercise.measureType) ? exercise.measureType : deriveMeasureType(exercise.series);
}

/** Unilateral: o campo do exercício, ou qualquer série marcada perSide. */
export function perSideOf(exercise: ExerciseLike): boolean {
  if (typeof exercise.perSide === 'boolean') return exercise.perSide;
  return (exercise.series ?? []).some((s) => s.perSide === true);
}

const DUMBBELL = /halter|dumbbell|kettlebell|\bkb\b/i;

/**
 * Incremento de progressão: o do exercício, ou o padrão pelo tipo de medida
 * (halter/kettlebell 2 kg, barra e máquinas 2,5 kg, peso do corpo +1 rep,
 * distância +5 m, tempo +5 s).
 */
export function incrementOf(exercise: ExerciseLike): number {
  if (typeof exercise.increment === 'number' && exercise.increment > 0) return exercise.increment;
  switch (measureTypeOf(exercise)) {
    case 'bodyweight_reps':
      return 1;
    case 'distance':
      return 5;
    case 'time':
      return 5;
    default:
      return DUMBBELL.test(exercise.name ?? '') ? 2 : 2.5;
  }
}

/** Unidade do incremento, para o texto da sugestão. */
export function incrementUnit(measure: MeasureType): 'kg' | 'rep' | 'm' | 's' {
  return measure === 'bodyweight_reps' ? 'rep' : measure === 'distance' ? 'm' : measure === 'time' ? 's' : 'kg';
}
