import { BadRequestException } from '@nestjs/common';
import { AnySeriesType } from '../common/series/series-type';

/** Tipos de medida aceitos na ficha semanal (distância só no modo programa). */
export const FICHA_MEASURE_TYPES = ['load_reps', 'bodyweight_reps', 'time'] as const;
export type FichaMeasureType = (typeof FICHA_MEASURE_TYPES)[number];

export interface FichaSeriesInput {
  type: AnySeriesType;
  repsMin?: number;
  repsMax?: number;
  durationSec?: number;
  restTime?: number;
}

/**
 * Séries coerentes com o tipo: "time" só com durationSec (sem reps); os
 * outros só com repsMin/repsMax (sem durationSec). Devolve as séries limpas,
 * com a ordem; série incoerente vira 400.
 */
export function normalizeFichaSeries(
  measureType: FichaMeasureType | undefined,
  series: FichaSeriesInput[],
) {
  const isTime = measureType === 'time';
  return series.map((entry, index) => {
    const base = {
      type: entry.type,
      order: index + 1,
      ...(entry.restTime !== undefined && { restTime: entry.restTime }),
    };
    if (isTime) {
      if (typeof entry.durationSec !== 'number') {
        throw new BadRequestException({
          code: 'SERIES_NEEDS_DURATION',
          message: 'Exercício por tempo: toda série precisa de durationSec.',
        });
      }
      return { ...base, durationSec: entry.durationSec };
    }
    if (typeof entry.repsMin !== 'number' || typeof entry.repsMax !== 'number') {
      throw new BadRequestException({
        code: 'SERIES_NEEDS_REPS',
        message: 'Exercício por repetições: toda série precisa de repsMin e repsMax.',
      });
    }
    return { ...base, repsMin: entry.repsMin, repsMax: entry.repsMax };
  });
}
