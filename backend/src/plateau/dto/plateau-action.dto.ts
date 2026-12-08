import { IsNumber, Max, Min } from 'class-validator';

export class PlateauActionDto {
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0.5)
  @Max(500)
  weight: number;
}
