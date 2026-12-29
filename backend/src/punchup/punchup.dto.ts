import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsMongoId,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  GYM_BOXING_KINDS,
  GYM_PROGRESS,
  GymBoxingKind,
  GymProgress,
} from '../program/activity.schema';
import {
  PUNCHUP_EQUIPMENT,
  PUNCHUP_LEVELS,
  PUNCHUP_STANCES,
  PunchupStance,
  VOICE_EVERY_SEC,
} from './punchup.schemas';
import type { PunchupLevel } from './content';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CLIENT_ID = /^[A-Za-z0-9_:.-]{6,80}$/;
const SLUG = /^[a-z0-9-]{2,40}$/;

class SessionChoiceDto {
  @IsString()
  @Matches(SLUG)
  slug: string;

  @IsOptional()
  @IsBoolean()
  short?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ArrayUnique()
  @IsIn(PUNCHUP_EQUIPMENT, { each: true })
  equipment?: string[];

  /** Dia (SP) em que a sessão foi feita; offline pode chegar até 3 dias depois. */
  @IsOptional()
  @Matches(DAY)
  date?: string;

  @IsOptional()
  @IsISO8601()
  startedAt?: string;
}

export class StartPunchupSessionDto extends SessionChoiceDto {
  @IsString()
  @Matches(CLIENT_ID)
  clientId: string;
}

export class PunchupPainDto {
  @IsIn(['stopped', 'discomfort'])
  outcome: 'stopped' | 'discomfort';

  @IsOptional()
  @IsISO8601()
  at?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

/** Round pulado no treino (corda ou shadow), para o Coach e o treinador verem o padrão. */
export class PunchupSkippedRoundDto {
  @IsInt()
  @Min(0)
  @Max(30)
  blockIndex: number;

  @IsIn(['rope', 'shadow'])
  kind: 'rope' | 'shadow';

  /** Índice do round no bloco, a partir de 0. */
  @IsInt()
  @Min(0)
  @Max(30)
  round: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  title?: string;
}

/** Conclusão com o feedback. Leva a escolha da sessão para funcionar mesmo se o início não chegou. */
export class CompletePunchupSessionDto extends SessionChoiceDto {
  @IsOptional()
  @IsISO8601()
  completedAt?: string;

  @IsInt()
  @Min(0)
  @Max(4 * 3600)
  workSec: number;

  @IsInt()
  @Min(0)
  @Max(5 * 3600)
  durationSec: number;

  @IsInt()
  @Min(0)
  @Max(30)
  shadowRoundsDone: number;

  @IsBoolean()
  completedAll: boolean;

  @IsInt()
  @Min(0)
  @Max(10)
  breath: number;

  @IsInt()
  @Min(0)
  @Max(10)
  technique: number;

  @IsInt()
  @Min(0)
  @Max(10)
  effort: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  /** Dor registrada no round, quando o "Senti dor" não chegou antes (offline). */
  @IsOptional()
  @ValidateNested()
  @Type(() => PunchupPainDto)
  pain?: PunchupPainDto;

  /** Rounds pulados (app novo). Ausente no app antigo. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => PunchupSkippedRoundDto)
  skippedRounds?: PunchupSkippedRoundDto[];

  /** Encerrou o treino antes do fim ("Encerrar treino aqui"). Só o app novo manda. */
  @IsOptional()
  @IsBoolean()
  endedEarly?: boolean;
}

export class GymBoxingDto {
  @IsOptional()
  @Matches(DAY)
  date?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  durationMin?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(GYM_BOXING_KINDS.length)
  @ArrayUnique()
  @IsIn(GYM_BOXING_KINDS, { each: true })
  activities?: GymBoxingKind[];

  @IsOptional()
  @IsBoolean()
  moreIntense?: boolean;

  /** "yes" | "some" | "no" (true/false ainda valem: sim/não). */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsIn([...GYM_PROGRESS, true, false])
  progress?: GymProgress | boolean | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdatePunchupSettingsDto {
  /** Nível escolhido nos primeiros passos (ou mudado à mão). Recomeça o XP do nível. */
  @IsOptional()
  @IsIn(PUNCHUP_LEVELS)
  level?: PunchupLevel;

  @IsOptional()
  @IsBoolean()
  voice?: boolean;

  @IsOptional()
  @IsIn(VOICE_EVERY_SEC)
  voiceEverySec?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  bellVolume?: number;

  @IsOptional()
  @IsIn(PUNCHUP_STANCES)
  stance?: PunchupStance;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ArrayUnique()
  @IsIn(PUNCHUP_EQUIPMENT, { each: true })
  equipment?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  weeklyBoxingTarget?: number;

  @IsOptional()
  @IsBoolean()
  onboardingDone?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsMongoId({ each: true })
  heavyLegWorkoutIds?: string[];

  /** Velocidade da fala das chamadas (0,7 = bem devagar · 1,6 = bem rápida). */
  @IsOptional()
  @IsNumber()
  @Min(0.7)
  @Max(1.6)
  voiceRate?: number;

  /** Cadência das chamadas (P4): os dois juntos; null nos dois volta para a do nível. */
  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(8)
  cadenceMinSec?: number | null;

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(8)
  cadenceMaxSec?: number | null;
}

export class RoundTemplateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name: string;

  /** Validados em punchup.logic (templateErrors): tipo, duração, intensidade e combos. */
  @IsArray()
  @ArrayMaxSize(30)
  segments: Array<{ type: string; durationSec: number; intensity: number; combos?: string[] }>;

  @IsInt()
  @Min(0)
  @Max(600)
  restBetweenRoundsSec: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export const TEMPLATE_ID = /^[a-z0-9-]{2,40}$/;

export class UpdatePunchupSessionDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  theme?: string;

  /** Validados em punchup.logic (sessionBlockErrors). */
  @IsOptional()
  @IsArray()
  blocks?: unknown[];

  @IsOptional()
  @IsObject()
  short?: { ropeRounds: number; shadowRoundIndexes: number[]; keepCircuit: false };

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  coachNote?: string;

  /** Volta a sessão ao conteúdo base (apaga o ajuste). */
  @IsOptional()
  @IsBoolean()
  reset?: boolean;
}

export class CoachNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  text: string;
}

export class GlossaryVideoDto {
  /** Link do YouTube; vazio tira o vídeo. */
  @IsString()
  @MaxLength(300)
  url: string;
}

export class ExtraPunchDto {
  @IsInt()
  @Min(7)
  @Max(20)
  number: number;

  /** Sem nome = remove o golpe. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;
}

export class PunchupRangeQueryDto {
  @IsOptional()
  @Matches(DAY)
  from?: string;

  @IsOptional()
  @Matches(DAY)
  to?: string;
}

export class PrecheckQueryDto {
  @IsString()
  @Matches(SLUG)
  slug: string;

  @IsOptional()
  @IsIn(['true', 'false', '1', '0'])
  short?: string;
}
