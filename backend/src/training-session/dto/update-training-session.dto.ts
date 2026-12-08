import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

/** Notas de 0 a 10 (esforço, sono, boxe). Todas opcionais. */
export class SessionRatingsDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  effort?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  sleep?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  boxing?: number;
}

export class UpdateTrainingSessionDto {
  @IsString()
  @IsNotEmpty()
  @IsIn(['completed', 'skipped'])
  status: 'completed' | 'skipped';

  /**
   * Quando o usuário concluiu, no relógio do aparelho. Vem da fila offline:
   * a conclusão pode chegar horas depois, e o tempo ativo não deve contar a
   * espera pela rede. O servidor limita o valor entre o último resume e agora.
   */
  @IsOptional()
  @Transform(({ obj, key }) => obj[key])
  @IsISO8601({ strict: true })
  completedAt?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => SessionRatingsDto)
  ratings?: SessionRatingsDto;
}
