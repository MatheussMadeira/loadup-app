import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { IsAtLeastRepsMin } from '../../common/validation/reps-range';

/** Série de um exercício da ficha (criar e editar usam a mesma). */
export class ExerciseSeriesDto {
  @IsIn(['warm-up', 'adjustment', 'working'])
  type: 'warm-up' | 'adjustment' | 'working';

  @IsInt()
  @Min(1)
  @Max(200)
  repsMin: number;

  @IsInt()
  @Min(1)
  @Max(200)
  @IsAtLeastRepsMin()
  repsMax: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3600)
  restTime?: number;
}
