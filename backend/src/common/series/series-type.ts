import { Transform } from 'class-transformer';

/**
 * Tipos de série (fase 2e). Os nomes antigos continuam aceitos na entrada e
 * lidos nos dados até o script de migração rodar (transição): toda
 * comparação passa por estes helpers, nunca por string solta.
 */
export const SERIES_TYPES = ['warmup', 'adaptation', 'work', 'drop', 'failure'] as const;
export type SeriesType = (typeof SERIES_TYPES)[number];

export const LEGACY_SERIES_TYPES = ['warm-up', 'adjustment', 'working'] as const;
export type LegacySeriesType = (typeof LEGACY_SERIES_TYPES)[number];

export type AnySeriesType = SeriesType | LegacySeriesType;
export const ANY_SERIES_TYPES: readonly AnySeriesType[] = [...SERIES_TYPES, ...LEGACY_SERIES_TYPES];

const FROM_LEGACY: Record<LegacySeriesType, SeriesType> = {
  'warm-up': 'warmup',
  adjustment: 'adaptation',
  working: 'work',
};

export function normalizeSeriesType(type: string | null | undefined): SeriesType | undefined {
  if (!type) return undefined;
  if ((SERIES_TYPES as readonly string[]).includes(type)) return type as SeriesType;
  return FROM_LEGACY[type as LegacySeriesType];
}

/**
 * Série de trabalho para as análises de carga (platô, progresso, sugestão,
 * alerta de faixa, deload): `work` e `failure` (até a falha é trabalho).
 * O drop set fica de fora: é uma extensão da série, não um novo ponto.
 */
export function isWorkSet(type: string | null | undefined): boolean {
  const t = normalizeSeriesType(type);
  return t === 'work' || t === 'failure';
}

/** Conta para o volume semanal por músculo: trabalho, até a falha e drop. */
export function countsForWeeklyVolume(type: string | null | undefined): boolean {
  const t = normalizeSeriesType(type);
  return t === 'work' || t === 'failure' || t === 'drop';
}

/** Valores de seriesType que são de trabalho, para filtros no Mongo. */
export const WORK_SET_VALUES: AnySeriesType[] = ['work', 'failure', 'working'];

/** DTO: grava sempre o nome novo (o antigo é aceito e convertido). */
export const NormalizeSeriesType = () =>
  Transform(({ obj, key }) => {
    const raw = obj[key];
    return typeof raw === 'string' ? (normalizeSeriesType(raw) ?? raw) : raw;
  });

/** Valores gravados que significam o mesmo tipo (o novo e o antigo). */
export function sameTypeValues(type: string): string[] {
  const t = normalizeSeriesType(type);
  if (!t) return [type];
  const legacy = (Object.keys(FROM_LEGACY) as LegacySeriesType[]).filter((k) => FROM_LEGACY[k] === t);
  return [t, ...legacy];
}

export function isSameSeriesType(a: string | null | undefined, b: string | null | undefined): boolean {
  return normalizeSeriesType(a) === normalizeSeriesType(b);
}
