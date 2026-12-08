import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CoachChatDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Escreva a pergunta' })
  @MaxLength(1000)
  message: string;

  /** Treino aberto na Execução (contexto "hoje"). */
  @IsOptional()
  @IsMongoId()
  workoutId?: string;

  /** Exercício na tela quando o Coach foi aberto. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  exerciseName?: string;
}

export class CoachHistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
