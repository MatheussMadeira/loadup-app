import type { Exercise, LoggedSet, Series } from "@/types";

import { measureOf } from "./program";
import { SERIES_LABEL } from "./seriesTypes";

/** Número em pt-BR sem casas desnecessárias: 26, 22,5. */
export function formatNumberBR(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(".", ",");
}

/**
 * Passo do + / − da carga (SPEC: vem do exercício). Usa o incremento do
 * exercício no treino quando ele está preenchido; vazio, o nome decide:
 * halter 2 kg, kettlebell 4 kg, o resto (barra, máquina, polia) 2,5 kg.
 * O teclado numérico cobre o resto.
 */
export function weightStepFor(exercise: { name: string; increment?: number | null; measureType?: string }): number {
  // Em peso do corpo, tempo ou distância o incremento é rep, s ou m: não serve de passo em kg.
  const incrementInKg = !exercise.measureType || exercise.measureType === "load_reps";
  if (incrementInKg && typeof exercise.increment === "number" && exercise.increment > 0) return exercise.increment;
  const name = exercise.name.toLowerCase();
  if (/halter|dumbbell|\bdb\b/.test(name)) return 2;
  if (/kettlebell|\bkb\b/.test(name)) return 4;
  return 2.5;
}

/** Descanso para leitura: 90 s, 2 min, 2:30 min. */
export function formatRest(seconds: number): string {
  if (seconds < 60) return `${seconds} S`;
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  return sec === 0 ? `${min} MIN` : `${min}:${String(sec).padStart(2, "0")} MIN`;
}

function goal(series: Series): string {
  const measure = measureOf(series);
  if (measure === "time") return `${series.durationSec} S`;
  if (measure === "distance") return `${series.distanceM} M`;
  return series.repsMin === series.repsMax ? `${series.repsMin}` : `${series.repsMin}–${series.repsMax}`;
}

/** "ALVO 5–6 · RIR 2 · DESCANSO 2 MIN" (SPEC da Execução). */
export function targetLine(series: Series, restSeconds: number | undefined, rirTarget?: number | null): string {
  const parts = [`ALVO ${goal(series)}${series.perSide ? " POR LADO" : ""}`];
  const rir = series.rirTarget ?? rirTarget;
  if (rir !== undefined && rir !== null) parts.push(`RIR ${rir}`);
  if (restSeconds) parts.push(`DESCANSO ${formatRest(restSeconds)}`);
  return parts.join(" · ");
}

/** "TRABALHO · SÉRIE 3 DE 4" (ou "· VOLTA 2/3" num circuito). */
export function seriesChipText(
  series: Series,
  seriesIndex: number,
  total: number,
  round?: { round: number; rounds: number },
): string {
  const label = SERIES_LABEL[series.type].toUpperCase();
  if (round) return `${label} · VOLTA ${round.round}/${round.rounds}`;
  return `${label} · SÉRIE ${seriesIndex + 1} DE ${total}`;
}

/** Resumo de uma série registrada: "26 kg × 6", "45 s", "200 m · 16 kg". */
export function loggedSummary(record: LoggedSet): string {
  const weight = record.weight !== undefined && record.weight !== null && record.weight > 0 ? `${formatNumberBR(record.weight)} kg` : null;
  if (record.durationSec !== undefined) return [`${record.durationSec} s`, weight].filter(Boolean).join(" · ");
  if (record.distanceM !== undefined) return [`${formatNumberBR(record.distanceM)} m`, weight].filter(Boolean).join(" · ");
  const reps = record.repsCompleted ?? 0;
  return weight ? `${weight} × ${reps}` : `${reps} reps`;
}

/** Meta de uma série futura: "26 kg × 5–6" ou só "5–6 reps". */
export function plannedSummary(series: Series): string {
  const measure = measureOf(series);
  const weight = series.suggestedWeight ? `${formatNumberBR(series.suggestedWeight)} kg` : null;
  if (measure === "time") return [`${series.durationSec} s`, weight].filter(Boolean).join(" · ");
  if (measure === "distance") return [`${series.distanceM} m`, weight].filter(Boolean).join(" · ");
  const reps = series.repsMin === series.repsMax ? `${series.repsMin}` : `${series.repsMin}–${series.repsMax}`;
  return weight ? `${weight} × ${reps}` : `${reps} reps`;
}

export interface SetRowView {
  marker: string;
  markerTone: "default" | "data";
  main: string;
  meta: string;
  status: "done" | "current" | "future";
}

/**
 * Linhas da lista de séries do exercício atual. Aquecimento ganha "A" e não
 * entra na numeração das séries de trabalho.
 */
export function setRows(
  exercise: Exercise,
  records: LoggedSet[] | undefined,
  currentSeriesIndex: number,
): SetRowView[] {
  let counter = 0;
  return exercise.series.map((series, index) => {
    const logged = records?.find((r) => r.exerciseName === exercise.name && r.seriesOrder === index + 1);
    const isWarmup = series.type === "warmup";
    if (!isWarmup) counter += 1;
    const status: SetRowView["status"] = logged ? "done" : index === currentSeriesIndex ? "current" : "future";
    const rir = logged?.rirActual ?? series.rirTarget;
    const meta = isWarmup ? "aquec." : rir !== undefined && rir !== null ? `RIR ${rir}` : SERIES_LABEL[series.type].toLowerCase();
    return {
      marker: isWarmup ? "A" : String(counter),
      markerTone: isWarmup ? "data" : "default",
      main: logged ? loggedSummary(logged) : status === "current" ? "agora" : plannedSummary(series),
      meta,
      status,
    };
  });
}

/** Um segmento por exercício: feito, atual ou por vir. */
export function exerciseProgress(
  exercises: Exercise[],
  records: LoggedSet[] | undefined,
  currentExerciseIndex: number,
): Array<"done" | "current" | "future"> {
  return exercises.map((exercise, index) => {
    const done = exercise.series.every((_, i) =>
      records?.some((r) => r.exerciseName === exercise.name && r.seriesOrder === i + 1),
    );
    if (index === currentExerciseIndex && !done) return "current";
    return done ? "done" : index === currentExerciseIndex ? "current" : "future";
  });
}

/** "Última vez: 24 kg × 6 · subir para 26" (a sugestão vem da progressão). */
export function lastTimeLine(
  last: { weight?: number | null; reps?: number | null } | null | undefined,
  suggestedWeight: number | null | undefined,
): { text: string; hint: string | null } | null {
  if (!last || last.weight === undefined || last.weight === null) return null;
  const text = `Última vez: ${formatNumberBR(last.weight)} kg${last.reps ? ` × ${last.reps}` : ""}`;
  const hint =
    suggestedWeight !== undefined && suggestedWeight !== null && suggestedWeight > last.weight
      ? `subir para ${formatNumberBR(suggestedWeight)}`
      : null;
  return { text, hint };
}

type MeasureTypeLike = string | null | undefined;
type SeriesMeasureLike = "reps" | "time" | "distance";

/**
 * Carga obrigatória? Só em carga × reps (ou exercício sem tipo, da ficha):
 * peso do corpo usa carga extra (0 vale), tempo e distância têm carga opcional.
 */
export function weightRequired(measureType: MeasureTypeLike, measure: SeriesMeasureLike = "reps"): boolean {
  if (measure !== "reps") return false;
  return !measureType || measureType === "load_reps";
}

/** Carga mínima aceita: 0,5 kg quando é obrigatória; 0 nos demais casos. */
export function minWeightFor(measureType: MeasureTypeLike, measure: SeriesMeasureLike = "reps"): number {
  return weightRequired(measureType, measure) ? 0.5 : 0;
}

/**
 * Valor inicial do campo de carga. Com carga anterior ou sugestão, ela;
 * sem nenhuma, vazio quando a carga é obrigatória (nada de 0,5 kg
 * inventado) e 0 nos demais casos.
 */
export function initialWeightValue(
  resolved: number | null | undefined,
  measureType: MeasureTypeLike,
  measure: SeriesMeasureLike = "reps",
): string {
  if (resolved != null && Number.isFinite(resolved)) return String(resolved);
  return weightRequired(measureType, measure) ? "" : "0";
}

/** A série pode ser concluída com esta carga? Vazio só vale quando ela é opcional. */
export function weightReady(value: string, measureType: MeasureTypeLike, measure: SeriesMeasureLike = "reps"): boolean {
  const trimmed = value.trim();
  const required = weightRequired(measureType, measure);
  if (trimmed === "") return !required;
  const parsed = parseFloat(trimmed.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed > 500) return false;
  return parsed >= minWeightFor(measureType, measure);
}
