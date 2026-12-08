import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { THEME_PREFERENCES, ThemePreference } from '../schemas/user.schema';

/**
 * Único formato aceito por PATCH /users/me. Qualquer outro campo (email,
 * passwordHash, timezone...) é recusado com 400 pelo ValidationPipe global
 * (whitelist + forbidNonWhitelisted).
 *
 * Os @Transform leem o valor cru do corpo (`obj[key]`): o ValidationPipe tem
 * enableImplicitConversion, que transformaria 123 em "123" e "sim" em true
 * antes da validação.
 */
export class UpdateProfileDto {
  @IsOptional()
  @Transform(({ obj, key }) => (typeof obj[key] === 'string' ? obj[key].trim() : obj[key]))
  @IsString()
  @Length(1, 60)
  name?: string;

  @IsOptional()
  @Transform(({ obj, key }) => obj[key])
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @Transform(({ obj, key }) => obj[key])
  @IsIn(THEME_PREFERENCES)
  themePreference?: ThemePreference;
}
