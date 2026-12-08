import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TrainingDomainModule } from '../training-domain/training-domain.module';
import { createAiProvider, readAiSettings } from './ai.config';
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
    { provide: AI_PROVIDER, useFactory: createAiProvider, inject: [AI_SETTINGS] },
    AiService,
  ],
})
export class AiModule {}
