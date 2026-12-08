import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CatalogExercise, CatalogExerciseSchema } from './catalog-exercise.schema';
import { ExerciseCatalogService } from './exercise-catalog.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: CatalogExercise.name, schema: CatalogExerciseSchema }]),
  ],
  providers: [ExerciseCatalogService],
  exports: [ExerciseCatalogService, MongooseModule],
})
export class ExerciseCatalogModule {}
