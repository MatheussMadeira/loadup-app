import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExerciseCatalogModule } from '../exercise-catalog/exercise-catalog.module';
import { Program, ProgramSchema } from '../program/program.schema';
import { TrainingSheet, TrainingSheetSchema } from '../training-sheet/schemas/training-sheet.schema';
import { WorkoutSuggestionsSyncListener } from './workout-suggestions.listener';
import { Workout, WorkoutSchema } from './workout.schema';
import { WorkoutsService } from './workouts.service';

@Module({
  imports: [
    ExerciseCatalogModule,
    MongooseModule.forFeature([
      { name: Workout.name, schema: WorkoutSchema },
      { name: Program.name, schema: ProgramSchema },
      { name: TrainingSheet.name, schema: TrainingSheetSchema },
    ]),
  ],
  providers: [WorkoutsService, WorkoutSuggestionsSyncListener],
  exports: [WorkoutsService, MongooseModule],
})
export class WorkoutsModule {}
