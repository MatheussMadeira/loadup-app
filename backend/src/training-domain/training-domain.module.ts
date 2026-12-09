import { Module } from '@nestjs/common';
import { ExerciseCatalogModule } from '../exercise-catalog/exercise-catalog.module';
import { ProgressionModule } from '../progression/progression.module';
import { WorkoutsModule } from '../workouts/workouts.module';
import { ProgramModule } from '../program/program.module';
import { PunchupController } from '../punchup/punchup.controller';
import { PunchupModule } from '../punchup/punchup.module';
import {
  CatalogController,
  HistoryController,
  WorkoutsController,
} from './training-domain.controller';
import { TrainingDomainService } from './training-domain.service';

@Module({
  imports: [ExerciseCatalogModule, WorkoutsModule, ProgressionModule, ProgramModule, PunchupModule],
  controllers: [CatalogController, WorkoutsController, HistoryController, PunchupController],
  providers: [TrainingDomainService],
  exports: [TrainingDomainService],
})
export class TrainingDomainModule {}
