import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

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

  @IsNotEmpty()
  exerciseName: string;

  @IsIn(['warm-up', 'adjustment', 'working'])
  seriesType: 'warm-up' | 'adjustment' | 'working';

  @IsNumber()
  @Min(1)
  seriesOrder: number;

  @IsNumber()
  @Min(0.5)
  @Max(500)
  weight: number;

  @IsNumber()
  @Min(0)
  @Max(1000)
  repsCompleted: number;

  @IsNumber()
  @Min(0)
  @Max(600)
  restTime: number;
}
