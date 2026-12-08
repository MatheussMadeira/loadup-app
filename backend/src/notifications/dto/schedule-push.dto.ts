import { Type } from 'class-transformer';
import {
  IsDefined,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  Validate,
  ValidateNested,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { RawValue } from '../../common/validation/raw-value';
import { isAllowedPushEndpoint } from '../push-endpoint';

/** Mesmo teto do descanso de uma série (I6). */
export const MAX_PUSH_DELAY_SECONDS = 3600;

@ValidatorConstraint({ name: 'pushEndpoint' })
export class PushEndpointConstraint implements ValidatorConstraintInterface {
  validate(value: unknown) {
    return isAllowedPushEndpoint(value);
  }
  defaultMessage() {
    return 'endpoint de push não suportado';
  }
}

class PushKeysDto {
  @RawValue()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  p256dh: string;

  @RawValue()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  auth: string;
}

export class PushSubscriptionDto {
  @RawValue()
  @Validate(PushEndpointConstraint)
  endpoint: string;

  /** O PushSubscription.toJSON() do navegador manda este campo (em geral null). */
  @IsOptional()
  expirationTime?: number | null;

  // ValidateNested sozinho deixa passar campo ausente.
  @IsDefined()
  @ValidateNested()
  @Type(() => PushKeysDto)
  keys: PushKeysDto;
}

export class SchedulePushDto {
  @IsDefined()
  @ValidateNested()
  @Type(() => PushSubscriptionDto)
  subscription: PushSubscriptionDto;

  @IsInt()
  @Min(1)
  @Max(MAX_PUSH_DELAY_SECONDS)
  delaySeconds: number;
}
