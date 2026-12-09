import type { FichaMeasureType, Series, SeriesPayload } from "@/types";

/** Opções do seletor de tipo no editor da ficha (distância só no modo programa). */
export const FICHA_MEASURE_OPTIONS: ReadonlyArray<{ value: FichaMeasureType; label: string; hint: string }> = [
  { value: "load_reps", label: "Carga × reps", hint: "Pede a carga em kg a cada série." },
  { value: "bodyweight_reps", label: "Peso do corpo", hint: "Carga extra opcional; começa em 0." },
  { value: "time", label: "Tempo", hint: "Cada série é medida em segundos." },
];

const DEFAULT_REPS = { repsMin: 8, repsMax: 12 };
const DEFAULT_SECONDS = 30;

/** Tipo do exercício na ficha: o gravado ou, sem ele, deduzido das séries. */
export function fichaMeasureOf(exercise: { measureType?: string | null; series?: Partial<Series>[] }): FichaMeasureType {
  const t = exercise.measureType;
  if (t === "load_reps" || t === "bodyweight_reps" || t === "time") return t;
  const series = exercise.series ?? [];
  if (series.length && series.every((s) => s.durationSec != null && s.repsMin == null)) return "time";
  return "load_reps";
}

/** Série nova no formato do tipo. */
export function newFichaSeries(measure: FichaMeasureType): Series {
  return measure === "time"
    ? ({ type: "work", durationSec: DEFAULT_SECONDS } as Series)
    : { type: "work", ...DEFAULT_REPS };
}

/**
 * Converte as séries ao trocar o tipo: para tempo, as reps máximas viram
 * segundos (45 reps de prancha → 45 s); de tempo para reps, faixa padrão 8–12.
 * Entre carga × reps e peso do corpo nada muda.
 */
export function convertFichaSeries(series: Series[], to: FichaMeasureType): Series[] {
  return series.map((s) => {
    const { repsMin, repsMax, durationSec, ...rest } = s;
    if (to === "time") {
      const seconds = durationSec ?? repsMax ?? repsMin ?? DEFAULT_SECONDS;
      return { ...rest, durationSec: Math.min(3600, Math.max(1, seconds)) } as Series;
    }
    return {
      ...rest,
      repsMin: repsMin ?? DEFAULT_REPS.repsMin,
      repsMax: repsMax ?? Math.max(repsMin ?? DEFAULT_REPS.repsMax, DEFAULT_REPS.repsMax),
    };
  });
}

/** Séries limpas para a API, coerentes com o tipo. */
export function fichaSeriesPayload(series: Series[], measure: FichaMeasureType): SeriesPayload[] {
  return series.map((s) => ({
    type: s.type,
    ...(measure === "time"
      ? { durationSec: Math.min(3600, Math.max(1, s.durationSec ?? DEFAULT_SECONDS)) }
      : { repsMin: s.repsMin, repsMax: Math.max(s.repsMin, s.repsMax) }),
    ...(s.restTime != null ? { restTime: s.restTime } : {}),
  }));
}
