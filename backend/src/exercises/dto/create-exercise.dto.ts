import {
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
  ArrayMinSize,
  ArrayMaxSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ExerciseSeriesDto } from './exercise-series.dto';
import { FICHA_MEASURE_TYPES, FichaMeasureType } from '../ficha-measure';

export class CreateExerciseDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  muscleGroup: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExerciseSeriesDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  series: ExerciseSeriesDto[];

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsOptional()
  @IsString()
  videoUrl?: string;

  @IsOptional()
  @IsString()
  tip?: string;

  /** Como o exercício é medido na ficha. Sem ele, carga × reps. */
  @IsOptional()
  @IsIn(FICHA_MEASURE_TYPES)
  measureType?: FichaMeasureType;
}
