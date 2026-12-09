import { Logger, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TrainingDomainModule } from '../training-domain/training-domain.module';
import { AiSettings, createAiProvider, describeAi, readAiSettings } from './ai.config';
import { AiController } from './ai.controller';
import { CoachMessage, CoachMessageSchema, CoachUsage, CoachUsageSchema } from './ai.schemas';
import { AI_PROVIDER, AI_SETTINGS, AiService } from './ai.service';

/** Fase 4: Coach com IA (Groq por padrão; ver ai.config.ts). */
@Module({
  imports: [
    TrainingDomainModule,
    MongooseModule.forFeature([
      { name: CoachMessage.name, schema: CoachMessageSchema },
      { name: CoachUsage.name, schema: CoachUsageSchema },
    ]),
  ],
  controllers: [AiController],
  providers: [
    { provide: AI_SETTINGS, useFactory: () => readAiSettings() },
    {
      provide: AI_PROVIDER,
      useFactory: (settings: AiSettings) => {
        const info = describeAi(settings);
        new Logger('Coach').log(
          `provedor=${info.provider} modelo=${info.model} configurado=${info.primaryConfigured}` +
            (info.primaryConfigured ? '' : ` (falta ${info.keyEnv} no ambiente)`) +
            (info.fallback
              ? ` · reserva=${info.fallback.provider} configurada=${info.fallback.configured}` +
                (info.fallback.configured ? '' : ` (falta ${info.fallback.keyEnv})`)
              : ''),
        );
        return createAiProvider(settings);
      },
      inject: [AI_SETTINGS],
    },
    AiService,
  ],
})
export class AiModule {}
