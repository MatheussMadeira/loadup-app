import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from '../users/schemas/user.schema';
import { UsersModule } from '../users/users.module';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { jwtConfig } from '../config/jwt.config';
import { RateLimitModule } from '../common/rate-limit/rate-limit.module';
import { RefreshToken, RefreshTokenSchema } from './tokens/refresh-token.schema';
import { TokenService } from './tokens/token.service';

@Module({
  imports: [
    ConfigModule,
    UsersModule,
    PassportModule,
    RateLimitModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => jwtConfig(configService),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: RefreshToken.name, schema: RefreshTokenSchema },
    ]),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, TokenService],
  // TokenService exportado para a fase 3 (OAuth do conector MCP) reaproveitar.
  exports: [AuthService, TokenService],
})
export class AuthModule {}
