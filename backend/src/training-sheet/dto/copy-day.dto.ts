import { Transform } from 'class-transformer';
import { IsIn, IsString, Matches } from 'class-validator';
import { RawValue } from '../../common/validation/raw-value';
import { VALID_DAYS } from '../../common/validation/days';

const lower = () =>
  Transform(({ obj, key }) => (typeof obj[key] === 'string' ? obj[key].toLowerCase() : obj[key]));

export class CopyDayDto {
  @RawValue()
  @IsString()
  @Matches(/^[a-f0-9]{24}$/i, { message: 'sourceUserId inválido' })
  sourceUserId: string;

  @lower()
  @IsIn(VALID_DAYS)
  sourceDayOfWeek: string;

  @lower()
  @IsIn(VALID_DAYS)
  targetDayOfWeek: string;
}
