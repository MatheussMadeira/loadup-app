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
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ACTIVITY_TYPES, ActivityType } from '../activity.schema';

/** Treinos na fila e opcionais: qualquer quantidade razoável (fase 2e). */
export const MAX_PROGRAM_WORKOUTS = 20;

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const raw = () => Transform(({ obj, key }) => obj[key]);

export class ProgramWeekDto {
  @IsInt()
  @Min(1)
  @Max(12)
  week: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  rirMin?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  rirMax?: number | null;

  @IsNumber()
  @Min(0.1)
  @Max(2)
  volumeMultiplier: number;
}

export class ProgramRestRuleDto {
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(MAX_PROGRAM_WORKOUTS)
  @IsMongoId({ each: true })
  workoutIds: string[];

  @IsInt()
  @Min(1)
  @Max(168)
  minHours: number;
}

/** Cria ou substitui o programa do usuário (e liga o modo programa). */
export class UpsertProgramDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name?: string;

  /** Início da semana 1 (YYYY-MM-DD, dia de SP). */
  @raw()
  @IsString()
  @Matches(DATE_ONLY, { message: 'startDate deve ser YYYY-MM-DD' })
  startDate: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  cycleWeeks?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => ProgramWeekDto)
  weeks?: ProgramWeekDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_PROGRAM_WORKOUTS)
  @IsMongoId({ each: true })
  rotation: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PROGRAM_WORKOUTS)
  @IsMongoId({ each: true })
  optional?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ProgramRestRuleDto)
  restRules?: ProgramRestRuleDto[];

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  /** Meta de treinos por semana (padrão 3). */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(14)
  weeklySessionTarget?: number;
}

/**
 * Atualização parcial do programa (MCP update_program): só os campos
 * enviados mudam. Sem programa ainda, rotation é obrigatória.
 */
export class UpdateProgramDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @raw()
  @IsString()
  @Matches(DATE_ONLY, { message: 'startDate deve ser YYYY-MM-DD' })
  startDate?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  cycleWeeks?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => ProgramWeekDto)
  weeks?: ProgramWeekDto[];

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_PROGRAM_WORKOUTS)
  @IsMongoId({ each: true })
  rotation?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PROGRAM_WORKOUTS)
  @IsMongoId({ each: true })
  optional?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ProgramRestRuleDto)
  restRules?: ProgramRestRuleDto[];

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(14)
  weeklySessionTarget?: number;
}

/** Liga/desliga o modo programa sem apagar nada. */
export class SetProgramActiveDto {
  @IsBoolean()
  active: boolean;
}

export class StartProgramSessionDto {
  @IsMongoId()
  workoutId: string;

  /** Id gerado no aparelho: o reenvio pela fila offline não cria nem troca nada. */
  @IsOptional()
  @IsString()
  @Matches(/^[\w-]{8,64}$/, { message: 'clientId inválido' })
  clientId?: string;

  /** Dia em que o treino começou (YYYY-MM-DD, SP); padrão hoje. Até 3 dias atrás. */
  @IsOptional()
  @raw()
  @IsString()
  @Matches(DATE_ONLY, { message: 'date deve ser YYYY-MM-DD' })
  date?: string;
}

export class LogActivityDto {
  @IsIn(ACTIVITY_TYPES)
  type: ActivityType;

  /** YYYY-MM-DD (dia de SP); sem data = hoje. */
  @IsOptional()
  @raw()
  @IsString()
  @Matches(DATE_ONLY, { message: 'date deve ser YYYY-MM-DD' })
  date?: string;
}

export class ListRangeQueryDto {
  @IsOptional()
  @raw()
  @IsString()
  @Matches(DATE_ONLY, { message: 'from deve ser YYYY-MM-DD' })
  from?: string;

  @IsOptional()
  @raw()
  @IsString()
  @Matches(DATE_ONLY, { message: 'to deve ser YYYY-MM-DD' })
  to?: string;
}

export class DateQueryDto {
  /** YYYY-MM-DD (dia de SP); sem data = hoje. */
  @IsOptional()
  @raw()
  @IsString()
  @Matches(DATE_ONLY, { message: 'date deve ser YYYY-MM-DD' })
  date?: string;
}

export class WeekQueryDto {
  /** Qualquer dia da semana desejada (YYYY-MM-DD, SP); sem data = esta semana. */
  @IsOptional()
  @raw()
  @IsString()
  @Matches(DATE_ONLY, { message: 'week deve ser YYYY-MM-DD' })
  week?: string;
}
