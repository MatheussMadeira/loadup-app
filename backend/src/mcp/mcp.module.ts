import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { RateLimitModule } from '../common/rate-limit/rate-limit.module';
import { jwtConfig } from '../config/jwt.config';
import { TrainingDomainModule } from '../training-domain/training-domain.module';
import { UsersModule } from '../users/users.module';
import { McpController } from './mcp.controller';
import { OAuthController } from './oauth.controller';
import { OAuthClient, OAuthClientSchema, OAuthCode, OAuthCodeSchema } from './oauth.schemas';
import { OAuthService } from './oauth.service';

/** Fase 3: conector MCP do claude.ai (OAuth + /mcp). */
@Module({
  imports: [
    AuthModule,
    UsersModule,
    RateLimitModule,
    TrainingDomainModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => jwtConfig(config),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: OAuthClient.name, schema: OAuthClientSchema },
      { name: OAuthCode.name, schema: OAuthCodeSchema },
    ]),
  ],
  controllers: [OAuthController, McpController],
  providers: [OAuthService],
})
export class McpModule {}
