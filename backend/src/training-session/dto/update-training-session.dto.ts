import { Transform } from 'class-transformer';
import { IsIn, IsISO8601, IsNotEmpty, IsOptional, IsString } from 'class-validator';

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
}
