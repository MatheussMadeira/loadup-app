import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AuthModule } from './auth/auth.module';
import { CalendarModule } from './calendar/calendar.module';
import { ProgressionModule } from './progression/progression.module';
import { TrainingSessionModule } from './training-session/training-session.module';
import { TrainingSheetModule } from './training-sheet/training-sheet.module';
import { UsersModule } from './users/users.module';
import { ExercisesModule } from './exercises/exercises.module';
import { ExercisesApiModule } from './exercises-api/exercises-api.module';
import { PlateauModule } from './plateau/plateau.module';
import { databaseConfig } from './config/database.config';
import { validateEnv } from './config/env.validation';
import { FriendshipModule } from './friendship/friendship.module';
import { NotificationModule } from './notification/notification.module';
import { NotificationsModule } from './notifications/notifications.module';
import { HealthController } from './health/health.controller';
import { WorkoutsModule } from './workouts/workouts.module';
import { ProgramModule } from './program/program.module';
import { TrainingDomainModule } from './training-domain/training-domain.module';
import { McpModule } from './mcp/mcp.module';
import { AiModule } from './ai/ai.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      // Nos testes o ambiente vem só de test/setup-env.ts: o .env local aponta
      // para o Atlas de produção e nunca pode ser carregado pelo Jest.
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      // Sem JWT_SECRET, MONGODB_URI e CORS_ORIGINS válidos a API não sobe.
      validate: validateEnv,
    }),
    EventEmitterModule.forRoot(),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => databaseConfig(configService),
      inject: [ConfigService],
    }),
    UsersModule,
    AuthModule,
    TrainingSheetModule,
    ExercisesModule,
    ExercisesApiModule,
    TrainingSessionModule,
    CalendarModule,
    ProgressionModule,
    PlateauModule,
    FriendshipModule,
    NotificationModule,
    NotificationsModule,
    WorkoutsModule,
    ProgramModule,
    TrainingDomainModule,
    McpModule,
    AiModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
