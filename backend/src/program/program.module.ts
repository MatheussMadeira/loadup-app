import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  TrainingSession,
  TrainingSessionSchema,
} from '../training-session/schemas/training-session.schema';
import { TrainingSessionModule } from '../training-session/training-session.module';
import { WorkoutsModule } from '../workouts/workouts.module';
import { ExerciseCatalogModule } from '../exercise-catalog/exercise-catalog.module';
import { Workout, WorkoutSchema } from '../workouts/workout.schema';
import { SuggestionService } from './suggestion.service';
import { Activity, ActivitySchema } from './activity.schema';
import { ActivitiesController, ProgramController, SuggestionsController } from './program.controller';
import { Program, ProgramSchema } from './program.schema';
import { ProgramService } from './program.service';

@Module({
  imports: [
    TrainingSessionModule,
    WorkoutsModule,
    ExerciseCatalogModule,
    MongooseModule.forFeature([
      { name: Program.name, schema: ProgramSchema },
      { name: Activity.name, schema: ActivitySchema },
      { name: TrainingSession.name, schema: TrainingSessionSchema },
    ]),
  ],
  controllers: [ProgramController, ActivitiesController, SuggestionsController],
  providers: [ProgramService, SuggestionService],
  exports: [ProgramService, SuggestionService],
})
export class ProgramModule {}
