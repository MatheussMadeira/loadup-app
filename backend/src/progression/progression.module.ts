import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProgressionController } from './progression.controller';
import { ProgressionService } from './progression.service';
import { HistoryService } from './history.service';
import { ExerciseCatalogModule } from '../exercise-catalog/exercise-catalog.module';
import { Activity, ActivitySchema } from '../program/activity.schema';
import { Workout, WorkoutSchema } from '../workouts/workout.schema';
import {
  TrainingSession,
  TrainingSessionSchema,
} from '../training-session/schemas/training-session.schema';
import {
  TrainingSheet,
  TrainingSheetSchema,
} from '../training-sheet/schemas/training-sheet.schema';

@Module({
  imports: [
    ExerciseCatalogModule,
    MongooseModule.forFeature([
      { name: TrainingSession.name, schema: TrainingSessionSchema },
      { name: TrainingSheet.name, schema: TrainingSheetSchema },
      { name: Activity.name, schema: ActivitySchema },
      { name: Workout.name, schema: WorkoutSchema },
    ]),
  ],
  controllers: [ProgressionController],
  providers: [ProgressionService, HistoryService],
  exports: [ProgressionService, HistoryService],
})
export class ProgressionModule {}
