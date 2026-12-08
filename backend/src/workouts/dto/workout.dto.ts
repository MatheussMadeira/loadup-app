import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { IsAtLeastRepsMin } from '../../common/validation/reps-range';
import { ANY_SERIES_TYPES, AnySeriesType, NormalizeSeriesType } from '../../common/series/series-type';
import { MEASURE_TYPES, MeasureType } from '../../common/exercise/measure-type';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/**
 * Série no formato do brief: { type, reps, load, rir, restSec }. Faixa de
 * repetições com repsMin/repsMax; séries por tempo (durationSec) ou
 * distância (distanceM); perSide para unilaterais.
 */
export class WorkoutSetDto {
  @IsOptional()
  @NormalizeSeriesType()
  @IsIn(ANY_SERIES_TYPES)
  type?: AnySeriesType;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  reps?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  repsMin?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  @IsAtLeastRepsMin()
  repsMax?: number;

  /** Carga sugerida, em kg (0 = peso do corpo). */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(500)
  load?: number;

  /** RIR alvo da série. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  rir?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3600)
  restSec?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3600)
  durationSec?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(50000)
  distanceM?: number;

  @IsOptional()
  @IsBoolean()
  perSide?: boolean;
}

/** Exercício de um treino: pelo nome (`exercise`) ou pelo id do catálogo. */
export class WorkoutExerciseDto {
  @IsOptional()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  exercise?: string;

  @IsOptional()
  @IsMongoId()
  exerciseId?: string;

  @IsOptional()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  muscleGroup?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => WorkoutSetDto)
  sets: WorkoutSetDto[];

  /** Exercícios com o mesmo groupId formam um circuito/superset. */
  @IsOptional()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  groupId?: string;

  /** Voltas do circuito (no primeiro exercício do grupo ou em todos). */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  rounds?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  tip?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  videoUrl?: string;

  /** Descanso entre as voltas do circuito, em segundos. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3600)
  restBetweenRoundsSec?: number;

  /** Como é medido; sem ele, deduzido das séries (carga × reps na dúvida). */
  @IsOptional()
  @IsIn(MEASURE_TYPES)
  measureType?: MeasureType;

  /** Unilateral (cada série de cada lado). */
  @IsOptional()
  @IsBoolean()
  perSide?: boolean;

  /** Exercício principal: +1 incremento no começo de cada ciclo. */
  @IsOptional()
  @IsBoolean()
  isMain?: boolean;

  /** Incremento de progressão (kg, reps, m ou s conforme a medida). */
  @IsOptional()
  @IsNumber()
  @Min(0.25)
  @Max(50)
  increment?: number;
}

export class CreateWorkoutDto {
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name: string;

  /** Rótulo curto do treino ("A", "Sup", "P1"); sem ele, deduzido do nome. */
  @IsOptional()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(4)
  label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => WorkoutExerciseDto)
  exercises?: WorkoutExerciseDto[];
}

export class UpdateWorkoutDto {
  @IsOptional()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name?: string;

  /** Rótulo curto do treino ("A", "Sup", "P1"); sem ele, deduzido do nome. */
  @IsOptional()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(4)
  label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  /** Substitui a lista inteira de exercícios. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => WorkoutExerciseDto)
  exercises?: WorkoutExerciseDto[];

  /** Reordena: os ids de todos os exercícios do treino, na ordem nova. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  exerciseOrder?: string[];
}

/** Alterar um exercício do treino: só os campos enviados mudam. */
export class UpdateWorkoutExerciseDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => WorkoutSetDto)
  sets?: WorkoutSetDto[];

  @IsOptional()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  muscleGroup?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(20)
  groupId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  rounds?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  tip?: string;

  /** Descanso entre as voltas do circuito, em segundos. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3600)
  restBetweenRoundsSec?: number;

  /** Como é medido; sem ele, deduzido das séries (carga × reps na dúvida). */
  @IsOptional()
  @IsIn(MEASURE_TYPES)
  measureType?: MeasureType;

  /** Unilateral (cada série de cada lado). */
  @IsOptional()
  @IsBoolean()
  perSide?: boolean;

  /** Exercício principal: +1 incremento no começo de cada ciclo. */
  @IsOptional()
  @IsBoolean()
  isMain?: boolean;

  /** Incremento de progressão (kg, reps, m ou s conforme a medida). */
  @IsOptional()
  @IsNumber()
  @Min(0.25)
  @Max(50)
  increment?: number;
}

/** Trocar o exercício: o novo pelo id do catálogo ou pelo nome. */
export class ReplaceWorkoutExerciseDto {
  @IsOptional()
  @IsMongoId()
  exerciseId?: string;

  @IsOptional()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  exercise?: string;

  @IsOptional()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  muscleGroup?: string;
}

export class DeleteWorkoutQueryDto {
  /** "true": tira do programa antes de apagar (em vez de 409). */
  @IsOptional()
  @IsIn(['true', 'false'])
  detach?: 'true' | 'false';
}
