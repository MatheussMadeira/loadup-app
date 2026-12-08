import { Module } from '@nestjs/common';
import { ExerciseCatalogModule } from '../exercise-catalog/exercise-catalog.module';
import { ProgressionModule } from '../progression/progression.module';
import { WorkoutsModule } from '../workouts/workouts.module';
import { ProgramModule } from '../program/program.module';
import { CatalogController, HistoryController, WorkoutsController } from './training-domain.controller';
import { TrainingDomainService } from './training-domain.service';

@Module({
  imports: [ExerciseCatalogModule, WorkoutsModule, ProgressionModule, ProgramModule],
  controllers: [CatalogController, WorkoutsController, HistoryController],
  providers: [TrainingDomainService],
  exports: [TrainingDomainService],
})
export class TrainingDomainModule {}
