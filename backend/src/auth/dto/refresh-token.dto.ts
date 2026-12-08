import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class RefreshTokenDto {
  // valor cru: sem a conversão implícita, 123 não vira "123"
  @Transform(({ obj, key }) => obj[key])
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  refreshToken: string;
}
