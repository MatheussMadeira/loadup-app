import { IsString, MaxLength, MinLength } from 'class-validator';
import { RawValue } from '../../common/validation/raw-value';

export class CancelPushDto {
  @RawValue()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  endpoint: string;
}
