import { Transform } from 'class-transformer';
import {
  IsISO8601,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { ANY_SERIES_TYPES, AnySeriesType, NormalizeSeriesType } from '../../common/series/series-type';

export class RecordSetDto {
  /**
   * Id gerado no cliente (UUID) para a série. Reenviar o mesmo clientId não
   * duplica o registro: é o que permite a fila offline repetir envios.
   * Opcional só para clientes antigos.
   */
  @IsOptional()
  @Transform(({ obj, key }) => obj[key])
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{8,64}$/, { message: 'clientId inválido' })
  clientId?: string;

  // Lê o valor bruto: com enableImplicitConversion, 123 viraria "123" e passaria.
  @Transform(({ obj, key }) => (typeof obj[key] === 'string' ? obj[key].trim() : obj[key]))
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  exerciseName: string;

  @NormalizeSeriesType()
  @IsIn(ANY_SERIES_TYPES)
  seriesType: AnySeriesType;

  @IsInt()
  @Min(1)
  @Max(50)
  seriesOrder: number;

  /**
   * Carga em kg (0 = peso do corpo). Obrigatória numa série por repetições;
   * ausente numa série só de tempo ou distância (fase 2).
   */
  @ValidateIf((o: RecordSetDto) => o.weight !== undefined || o.repsCompleted !== undefined)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(500)
  weight?: number;

  /**
   * Mesmo teto do repsMax da ficha (200). Obrigatório quando a série não é
   * de tempo nem de distância.
   */
  @ValidateIf(
    (o: RecordSetDto) =>
      o.repsCompleted !== undefined || (o.durationSec === undefined && o.distanceM === undefined),
  )
  @IsInt()
  @Min(0)
  @Max(200)
  repsCompleted?: number;

  /** Série por tempo, em segundos (fase 2). */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3600)
  durationSec?: number;

  /** Série por distância, em metros (fase 2). */
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(1)
  @Max(50000)
  distanceM?: number;

  /** Repetições na reserva informadas pelo usuário (fase 2). */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  rirActual?: number;

  /** Série por lado (fase 2e). */
  @IsOptional()
  @IsIn(['left', 'right', null])
  side?: 'left' | 'right' | null;

  /** Quando a série foi feita, no aparelho (ISO 8601). Padrão: agora. */
  @IsOptional()
  @Transform(({ obj, key }) => obj[key])
  @IsISO8601({ strict: true }, { message: 'completedAt deve ser uma data ISO 8601' })
  completedAt?: string;

  /** Segundos. Mesmo teto da ficha: descanso longo não pode fazer a série ser recusada. */
  @IsInt()
  @Min(0)
  @Max(3600)
  restTime: number;
}

/**
 * PATCH de série: só peso, reps, descanso e, numa série de tempo ou
 * distância, o tempo e a distância mudam (I5). Os demais campos são
 * aceitos e ignorados porque versões do app ainda abertas mandam o payload
 * inteiro; o front atual já manda só os três.
 */
export class UpdateRecordDto {
  /** 0 = peso do corpo (fase 2), como no POST. */
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(500)
  weight?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(200)
  repsCompleted?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3600)
  restTime?: number;

  /** Mesmos limites do POST. Só numa série que já é por tempo. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3600)
  durationSec?: number;

  /** Mesmos limites do POST. Só numa série que já é por distância. */
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(1)
  @Max(50000)
  distanceM?: number;

  /** Legado, ignorado. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  exerciseName?: string;

  /** Legado, ignorado. */
  @IsOptional()
  @IsIn(ANY_SERIES_TYPES)
  seriesType?: string;

  /** Legado, ignorado. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  seriesOrder?: number;
}
