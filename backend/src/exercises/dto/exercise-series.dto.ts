import { IsIn, IsInt, IsOptional, Max, Min, ValidateIf } from 'class-validator';
import { IsAtLeastRepsMin } from '../../common/validation/reps-range';
import {
  ANY_SERIES_TYPES,
  AnySeriesType,
  NormalizeSeriesType,
} from '../../common/series/series-type';

/**
 * Série de um exercício da ficha (criar e editar usam a mesma). Por
 * repetições (repsMin/repsMax) ou por tempo (durationSec, exercício "time").
 */
export class ExerciseSeriesDto {
  @NormalizeSeriesType()
  @IsIn(ANY_SERIES_TYPES)
  type: AnySeriesType;

  @ValidateIf((o: ExerciseSeriesDto) => o.durationSec === undefined)
  @IsInt()
  @Min(1)
  @Max(200)
  repsMin?: number;

  @ValidateIf((o: ExerciseSeriesDto) => o.durationSec === undefined)
  @IsInt()
  @Min(1)
  @Max(200)
  @IsAtLeastRepsMin()
  repsMax?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3600)
  durationSec?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3600)
  restTime?: number;
}
