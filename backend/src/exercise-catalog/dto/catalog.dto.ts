import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class ListCatalogQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class CreateCustomExerciseDto {
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  muscleGroup: string;

  @IsOptional()
  @IsIn(['reps', 'time', 'distance'])
  measure?: 'reps' | 'time' | 'distance';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  tip?: string;
}
