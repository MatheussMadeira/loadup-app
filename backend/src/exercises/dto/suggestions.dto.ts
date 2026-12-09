import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { RawValue } from '../../common/validation/raw-value';

/** Limites da carga sugerida (ajuste manual da sugestão). */
const WEIGHT = { min: 0.5, max: 500 };
/** Sugestão gravada ao concluir uma série: mesmos limites do registro (0 = peso do corpo). */
const RECORDED_WEIGHT = { min: 0, max: 500 };

export class ReorderExercisesDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  orderedIds: string[];
}

/** suggestedWeight obrigatório no corpo; null limpa a sugestão. */
export class SuggestedWeightDto {
  @ValidateIf((o) => o.suggestedWeight !== null)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(WEIGHT.min)
  @Max(WEIGHT.max)
  suggestedWeight: number | null;
}

export class SeriesSuggestionsDto {
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(RECORDED_WEIGHT.min)
  @Max(RECORDED_WEIGHT.max)
  suggestedWeight?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(200)
  suggestedReps?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3600)
  suggestedRestTime?: number | null;
}

export class BulkSuggestedWeightItemDto extends SuggestedWeightDto {
  @IsInt()
  @Min(1)
  @Max(50)
  seriesOrder: number;
}

export class BulkSuggestedWeightDto {
  @IsDefined()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => BulkSuggestedWeightItemDto)
  updates: BulkSuggestedWeightItemDto[];

  @IsOptional()
  @RawValue()
  @IsBoolean()
  markAsNew?: boolean;
}
