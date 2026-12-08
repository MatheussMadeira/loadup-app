import { IsIn } from 'class-validator';
import { RawValue } from '../../common/validation/raw-value';

export class MarkDayDto {
  @RawValue()
  @IsIn(['completed', 'skipped', 'reset'])
  action: 'completed' | 'skipped' | 'reset';
}
