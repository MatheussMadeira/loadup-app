import { ConfigService } from '@nestjs/config';

/** Sem fallback: JWT_SECRET é exigida por validateEnv no boot. */
export const jwtConfig = (configService: ConfigService) => ({
  secret: configService.getOrThrow<string>('JWT_SECRET'),
  signOptions: {
    // Access token curto: o cliente renova com o refresh token (ver TokenService).
    expiresIn: configService.get<string>('JWT_EXPIRES_IN') || '1h',
  },
});
