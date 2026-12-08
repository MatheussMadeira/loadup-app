import type { SeriesType } from "@/types/trainingSheet";

/**
 * Tipos de série da API (fase 2e) em todas as telas (fase R). Dados antigos
 * guardados no aparelho (fila offline) ainda podem ter os nomes anteriores:
 * normalizeSeriesType converte na leitura.
 */
export const SERIES_TYPES: readonly SeriesType[] = ["warmup", "adaptation", "work", "drop", "failure"];

const FROM_LEGACY: Record<string, SeriesType> = { "warm-up": "warmup", adjustment: "adaptation", working: "work" };

export function normalizeSeriesType(type: string | null | undefined): SeriesType {
  if (type && (SERIES_TYPES as readonly string[]).includes(type)) return type as SeriesType;
  return (type && FROM_LEGACY[type]) || "work";
}

/** Séries de trabalho (progresso, recordes, carga sugerida): trabalho e até a falha. */
export const isWorkSet = (type: string | null | undefined) => {
  const t = normalizeSeriesType(type);
  return t === "work" || t === "failure";
};

/** Volume semanal: trabalho, até a falha e drop set. */
export const countsForWeeklyVolume = (type: string | null | undefined) =>
  isWorkSet(type) || normalizeSeriesType(type) === "drop";

export const SERIES_LABEL: Record<SeriesType, string> = {
  warmup: "Aquecimento",
  adaptation: "Adaptação",
  work: "Trabalho",
  drop: "Drop set",
  failure: "Até a falha",
};

export const SERIES_SHORT: Record<SeriesType, string> = {
  warmup: "Aquec.",
  adaptation: "Adapt.",
  work: "Trab.",
  drop: "Drop",
  failure: "Falha",
};

export const seriesLabel = (type: string | null | undefined) => SERIES_LABEL[normalizeSeriesType(type)];
export const seriesUpper = (type: string | null | undefined) => seriesLabel(type).toUpperCase();
