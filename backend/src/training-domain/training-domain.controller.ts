import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { CreateCustomExerciseDto, ListCatalogQueryDto } from '../exercise-catalog/dto/catalog.dto';
import { ListRangeQueryDto, WeekQueryDto } from '../program/dto/program.dto';
import {
  CreateWorkoutDto,
  DeleteWorkoutQueryDto,
  ReplaceWorkoutExerciseDto,
  UpdateWorkoutDto,
  UpdateWorkoutExerciseDto,
  WorkoutExerciseDto,
} from '../workouts/dto/workout.dto';
import { BulkSuggestedWeightDto } from '../exercises/dto/suggestions.dto';
import { TrainingDomainService } from './training-domain.service';

/** Catálogo com id + personalizados. (/exercises é a busca na API externa.) */
@Controller('catalog/exercises')
@UseGuards(JwtAuthGuard)
export class CatalogController {
  constructor(private readonly domain: TrainingDomainService) {}

  @Get()
  list(@CurrentUser('id') userId: string, @Query() query: ListCatalogQueryDto) {
    return this.domain.listExercises(userId, query.q, query.limit);
  }

  @Get(':exerciseId')
  get(@CurrentUser('id') userId: string, @Param('exerciseId') exerciseId: string) {
    return this.domain.getExercise(userId, exerciseId);
  }

  @Post()
  create(@CurrentUser('id') userId: string, @Body() body: CreateCustomExerciseDto) {
    return this.domain.createCustomExercise(userId, body);
  }
}

@Controller('workouts')
@UseGuards(JwtAuthGuard)
export class WorkoutsController {
  constructor(private readonly domain: TrainingDomainService) {}

  @Get()
  list(@CurrentUser('id') userId: string) {
    return this.domain.listWorkouts(userId);
  }

  @Get(':workoutId')
  get(@CurrentUser('id') userId: string, @Param('workoutId') workoutId: string) {
    return this.domain.getWorkout(userId, workoutId);
  }

  @Post()
  create(@CurrentUser('id') userId: string, @Body() body: CreateWorkoutDto) {
    return this.domain.createWorkout(userId, body);
  }

  /** Cada dia de treino da ficha semanal vira um treino, na ordem da ficha. */
  @Post('from-sheet')
  fromSheet(@CurrentUser('id') userId: string) {
    return this.domain.createWorkoutsFromSheet(userId);
  }

  @Patch(':workoutId')
  update(@CurrentUser('id') userId: string, @Param('workoutId') workoutId: string, @Body() body: UpdateWorkoutDto) {
    return this.domain.updateWorkout(userId, workoutId, body);
  }

  @Delete(':workoutId')
  remove(@CurrentUser('id') userId: string, @Param('workoutId') workoutId: string, @Query() query: DeleteWorkoutQueryDto) {
    return this.domain.deleteWorkout(userId, workoutId, { detach: query.detach === 'true' });
  }

  @Post(':workoutId/exercises')
  addExercise(
    @CurrentUser('id') userId: string,
    @Param('workoutId') workoutId: string,
    @Body() body: WorkoutExerciseDto,
  ) {
    return this.domain.addExerciseToWorkout(userId, workoutId, body);
  }

  @Patch(':workoutId/exercises/:exerciseId')
  updateExercise(
    @CurrentUser('id') userId: string,
    @Param('workoutId') workoutId: string,
    @Param('exerciseId') exerciseId: string,
    @Body() body: UpdateWorkoutExerciseDto,
  ) {
    return this.domain.updateWorkoutExercise(userId, workoutId, exerciseId, body);
  }

  /** Troca o exercício por outro mantendo séries e posição. */
  @Post(':workoutId/exercises/:exerciseId/replace')
  replaceExercise(
    @CurrentUser('id') userId: string,
    @Param('workoutId') workoutId: string,
    @Param('exerciseId') exerciseId: string,
    @Body() body: ReplaceWorkoutExerciseDto,
  ) {
    return this.domain.replaceWorkoutExercise(userId, workoutId, exerciseId, body);
  }

  /** Mesmo corpo da ficha: { updates: [{ seriesOrder, suggestedWeight }], markAsNew? }. */
  @Patch(':workoutId/exercises/:exerciseId/suggested-weight')
  setSuggestedWeight(
    @CurrentUser('id') userId: string,
    @Param('workoutId') workoutId: string,
    @Param('exerciseId') exerciseId: string,
    @Body() body: BulkSuggestedWeightDto,
  ) {
    return this.domain.setSuggestedWeight(userId, workoutId, exerciseId, body.updates, body.markAsNew);
  }

  @Delete(':workoutId/exercises/:exerciseId')
  removeExercise(
    @CurrentUser('id') userId: string,
    @Param('workoutId') workoutId: string,
    @Param('exerciseId') exerciseId: string,
  ) {
    return this.domain.removeWorkoutExercise(userId, workoutId, exerciseId);
  }
}

@Controller()
@UseGuards(JwtAuthGuard)
export class HistoryController {
  constructor(private readonly domain: TrainingDomainService) {}

  @Get('history')
  history(@CurrentUser('id') userId: string, @Query() query: ListRangeQueryDto) {
    return this.domain.getHistory(userId, query);
  }

  /** Fase 2e: séries por grupo muscular na semana (seg–dom) do dia `week` (padrão hoje). Antes de progress/:exerciseId. */
  @Get('progress/weekly-sets')
  weeklySets(@CurrentUser('id') userId: string, @Query() query: WeekQueryDto) {
    return this.domain.getWeeklySetsByMuscle(userId, query.week);
  }

  @Get('progress/:exerciseId')
  progress(@CurrentUser('id') userId: string, @Param('exerciseId') exerciseId: string) {
    return this.domain.getProgress(userId, exerciseId);
  }
}
