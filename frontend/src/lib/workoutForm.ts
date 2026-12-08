import type {
  ApiSeries,
  ApiSeriesType,
  ApiWorkoutExercise,
  MeasureType,
  UpdateWorkoutExercisePayload,
  WorkoutExercisePayload,
  WorkoutSetPayload,
} from "@/types/workoutEditor";

/** Formulário de um exercício do treino do programa (adicionar e editar). */
export interface SetForm {
  type: ApiSeriesType;
  repsMin: number | null;
  repsMax: number | null;
  durationSec: number | null;
  distanceM: number | null;
  load: number | null;
  rir: number | null;
  restSec: number | null;
}

export interface ExerciseForm {
  name: string;
  muscleGroup: string;
  measureType: MeasureType;
  perSide: boolean;
  isMain: boolean;
  /** Vazio = fora de circuito. */
  groupId: string;
  rounds: number | null;
  restBetweenRoundsSec: number | null;
  tip?: string;
  videoUrl?: string;
  sets: SetForm[];
}

export const SERIES_TYPE_OPTIONS: Array<{ value: ApiSeriesType; label: string }> = [
  { value: "warmup", label: "Aquec." },
  { value: "adaptation", label: "Adapt." },
  { value: "work", label: "Trabalho" },
  { value: "drop", label: "Drop" },
  { value: "failure", label: "Falha" },
];

export const MEASURE_OPTIONS: Array<{ value: MeasureType; label: string }> = [
  { value: "load_reps", label: "Carga × reps" },
  { value: "bodyweight_reps", label: "Peso do corpo" },
  { value: "time", label: "Tempo" },
  { value: "distance", label: "Distância" },
];

export const MAX_SETS = 20;

const usesReps = (m: MeasureType) => m === "load_reps" || m === "bodyweight_reps";

export function emptySet(measure: MeasureType = "load_reps", type: ApiSeriesType = "work"): SetForm {
  return {
    type,
    repsMin: usesReps(measure) ? 8 : null,
    repsMax: usesReps(measure) ? 12 : null,
    durationSec: measure === "time" ? 30 : null,
    distanceM: measure === "distance" ? 100 : null,
    load: null,
    rir: null,
    restSec: null,
  };
}

export function emptyExerciseForm(): ExerciseForm {
  return {
    name: "",
    muscleGroup: "",
    measureType: "load_reps",
    perSide: false,
    isMain: false,
    groupId: "",
    rounds: null,
    restBetweenRoundsSec: null,
    sets: [emptySet()],
  };
}

/** Medida do exercício; dados antigos sem o campo: deduzida das séries. */
export function measureTypeOf(exercise: Pick<ApiWorkoutExercise, "measureType" | "series">): MeasureType {
  if (exercise.measureType) return exercise.measureType;
  const s = exercise.series;
  if (s.length && s.every((x) => x.durationSec != null && x.repsMin == null)) return "time";
  if (s.length && s.every((x) => x.distanceM != null && x.repsMin == null)) return "distance";
  return "load_reps";
}

const n = (v: number | null | undefined) => (v === undefined || v === null ? null : v);

export function setFormFrom(series: ApiSeries): SetForm {
  return {
    type: series.type,
    repsMin: n(series.repsMin),
    repsMax: n(series.repsMax ?? series.repsMin),
    durationSec: n(series.durationSec),
    distanceM: n(series.distanceM),
    load: n(series.suggestedWeight),
    rir: n(series.rirTarget),
    restSec: n(series.restTime),
  };
}

export function exerciseFormFrom(exercise: ApiWorkoutExercise): ExerciseForm {
  return {
    name: exercise.name,
    muscleGroup: exercise.muscleGroup,
    measureType: measureTypeOf(exercise),
    perSide: exercise.perSide ?? exercise.series.some((s) => s.perSide === true),
    isMain: exercise.isMain ?? false,
    groupId: exercise.groupId ?? "",
    rounds: n(exercise.rounds),
    restBetweenRoundsSec: n(exercise.restBetweenRoundsSec),
    tip: exercise.tip,
    videoUrl: exercise.videoUrl,
    sets: exercise.series.length ? exercise.series.map(setFormFrom) : [emptySet(measureTypeOf(exercise))],
  };
}

/** Troca a medida mantendo o tipo e o descanso das séries; os alvos voltam ao padrão da medida nova. */
export function withMeasure(form: ExerciseForm, measure: MeasureType): ExerciseForm {
  if (form.measureType === measure) return form;
  const keepReps = usesReps(form.measureType) && usesReps(measure);
  return {
    ...form,
    measureType: measure,
    sets: form.sets.map((s) => {
      const base = emptySet(measure, s.type);
      return {
        ...base,
        rir: s.rir,
        restSec: s.restSec,
        ...(keepReps && { repsMin: s.repsMin, repsMax: s.repsMax }),
        load: measure === "load_reps" ? s.load : null,
      };
    }),
  };
}

const inRange = (v: number | null, min: number, max: number) => v !== null && Number.isFinite(v) && v >= min && v <= max;

/** Primeiro problema do formulário, ou null. */
export function validateExerciseForm(form: ExerciseForm, { requireName = true } = {}): string | null {
  if (requireName && !form.name.trim()) return "Dê um nome ao exercício.";
  if (requireName && form.name.trim().length > 80) return "Nome com no máximo 80 caracteres.";
  if (!form.muscleGroup.trim()) return "Escolha o grupo muscular.";
  if (!form.sets.length) return "Adicione pelo menos uma série.";
  if (form.sets.length > MAX_SETS) return `No máximo ${MAX_SETS} séries.`;
  for (let i = 0; i < form.sets.length; i += 1) {
    const s = form.sets[i];
    const label = `Série ${i + 1}`;
    if (usesReps(form.measureType)) {
      if (!inRange(s.repsMin, 1, 200) || !inRange(s.repsMax, 1, 200)) return `${label}: repetições entre 1 e 200.`;
      if ((s.repsMax as number) < (s.repsMin as number)) return `${label}: o máximo de reps é menor que o mínimo.`;
    }
    if (form.measureType === "time" && !inRange(s.durationSec, 1, 3600)) return `${label}: tempo entre 1 e 3600 s.`;
    if (form.measureType === "distance" && !inRange(s.distanceM, 1, 50000)) return `${label}: distância entre 1 e 50000 m.`;
    if (s.load !== null && !inRange(s.load, 0, 500)) return `${label}: carga entre 0 e 500 kg.`;
    if (s.rir !== null && (!inRange(s.rir, 0, 10) || !Number.isInteger(s.rir))) return `${label}: RIR inteiro entre 0 e 10.`;
    if (s.restSec !== null && !inRange(s.restSec, 1, 3600)) return `${label}: descanso entre 1 e 3600 s.`;
  }
  if (form.groupId.trim().length > 20) return "Nome do circuito com no máximo 20 caracteres.";
  if (form.groupId.trim()) {
    if (form.rounds !== null && !inRange(form.rounds, 1, 20)) return "Voltas do circuito entre 1 e 20.";
    if (form.restBetweenRoundsSec !== null && !inRange(form.restBetweenRoundsSec, 0, 3600)) {
      return "Descanso entre voltas entre 0 e 3600 s.";
    }
  }
  return null;
}

function setPayload(s: SetForm, form: ExerciseForm): WorkoutSetPayload {
  const out: WorkoutSetPayload = { type: s.type, perSide: form.perSide };
  if (usesReps(form.measureType)) {
    out.repsMin = s.repsMin as number;
    out.repsMax = s.repsMax as number;
  }
  if (form.measureType === "time") out.durationSec = s.durationSec as number;
  if (form.measureType === "distance") out.distanceM = s.distanceM as number;
  if (form.measureType === "load_reps" && s.load !== null) out.load = s.load;
  if (s.rir !== null) out.rir = s.rir;
  if (s.restSec !== null) out.restSec = s.restSec;
  return out;
}

function commonPayload(form: ExerciseForm): UpdateWorkoutExercisePayload {
  const groupId = form.groupId.trim();
  return {
    muscleGroup: form.muscleGroup.trim(),
    sets: form.sets.map((s) => setPayload(s, form)),
    measureType: form.measureType,
    perSide: form.perSide,
    isMain: form.isMain,
    groupId,
    ...(groupId && form.rounds !== null && { rounds: form.rounds }),
    ...(groupId && form.restBetweenRoundsSec !== null && { restBetweenRoundsSec: form.restBetweenRoundsSec }),
  };
}

/** POST /workouts/:id/exercises. Pelo nome: a API acha no catálogo ou cria o personalizado. */
export function toCreatePayload(form: ExerciseForm): WorkoutExercisePayload {
  const { groupId, ...rest } = commonPayload(form);
  return {
    exercise: form.name.trim(),
    ...rest,
    ...(groupId && { groupId }),
    ...(form.tip && { tip: form.tip.slice(0, 300) }),
    ...(form.videoUrl && { videoUrl: form.videoUrl.slice(0, 500) }),
  };
}

/** PATCH /workouts/:id/exercises/:exerciseId. groupId "" tira do circuito. */
export function toUpdatePayload(form: ExerciseForm): UpdateWorkoutExercisePayload {
  return commonPayload(form);
}

/** Resumo de uma série para a lista: "8–12 reps · RIR 2 · 90 s". */
export function setSummary(series: ApiSeries, perSide = false): string {
  let base: string;
  if (series.repsMin == null && series.durationSec != null) base = `${series.durationSec} s`;
  else if (series.repsMin == null && series.distanceM != null) base = `${series.distanceM} m`;
  else if (series.repsMin === (series.repsMax ?? series.repsMin)) base = `${series.repsMin} reps`;
  else base = `${series.repsMin}–${series.repsMax} reps`;
  const parts = [perSide || series.perSide ? `${base} por lado` : base];
  if (series.suggestedWeight != null && series.suggestedWeight > 0) parts.push(`${series.suggestedWeight} kg`);
  if (series.rirTarget != null) parts.push(`RIR ${series.rirTarget}`);
  if (series.restTime != null) parts.push(`${series.restTime} s`);
  return parts.join(" · ");
}

/** Move o item de `index` em `delta` posições (ordem nova; a original não muda). */
export function moved<T>(list: T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
