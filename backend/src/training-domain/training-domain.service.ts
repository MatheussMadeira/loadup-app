import { Injectable } from '@nestjs/common';
import { ExerciseCatalogService, CustomExerciseInput } from '../exercise-catalog/exercise-catalog.service';
import { HistoryService } from '../progression/history.service';
import { ProgramInput, ProgramService } from '../program/program.service';
import { SuggestionService } from '../program/suggestion.service';
import {
  ReplaceExerciseInput,
  WorkoutExerciseInput,
  WorkoutExerciseUpdate,
  WorkoutInput,
  WorkoutsService,
  WorkoutUpdate,
} from '../workouts/workouts.service';

/**
 * Camada de serviço da fase 2 (loadup-brief.md): as funções de domínio que
 * as rotas REST, o servidor MCP (fase 3) e a IA do app (fase 4) chamam. A
 * regra de negócio fica nos serviços abaixo; aqui é o contrato estável.
 */
@Injectable()
export class TrainingDomainService {
  constructor(
    private readonly catalog: ExerciseCatalogService,
    private readonly workouts: WorkoutsService,
    private readonly history: HistoryService,
    private readonly program: ProgramService,
    private readonly suggestions: SuggestionService,
  ) {}

  listExercises(userId: string, query?: string, limit?: number) {
    return this.catalog.listExercises(userId, query, limit);
  }

  getExercise(userId: string, exerciseId: string) {
    return this.catalog.getExercise(userId, exerciseId);
  }

  createCustomExercise(userId: string, data: CustomExerciseInput) {
    return this.catalog.createCustom(userId, data);
  }

  listWorkouts(userId: string) {
    return this.workouts.listWorkouts(userId);
  }

  getWorkout(userId: string, workoutId: string) {
    return this.workouts.getWorkout(userId, workoutId);
  }

  createWorkout(userId: string, data: WorkoutInput) {
    return this.workouts.createWorkout(userId, data);
  }

  updateWorkout(userId: string, workoutId: string, data: WorkoutUpdate) {
    return this.workouts.updateWorkout(userId, workoutId, data);
  }

  /** detach: tira o treino do programa (fila, opcionais, regras) antes de apagar. */
  deleteWorkout(userId: string, workoutId: string, options: { detach?: boolean } = {}) {
    return this.workouts.deleteWorkout(userId, workoutId, options);
  }

  /** Troca o exercício mantendo séries e posição; o histórico do antigo fica. */
  replaceWorkoutExercise(userId: string, workoutId: string, exerciseId: string, data: ReplaceExerciseInput) {
    return this.workouts.replaceWorkoutExercise(userId, workoutId, exerciseId, data);
  }

  /** Cada dia de treino da ficha semanal vira um treino, na ordem da ficha. */
  createWorkoutsFromSheet(userId: string) {
    return this.workouts.createWorkoutsFromSheet(userId);
  }

  /** O programa do usuário (ativo ou não), ou null. */
  getProgram(userId: string) {
    return this.program.getProgram(userId);
  }

  /** Atualização parcial do programa (cria com a fila, se ainda não existir). */
  updateProgram(userId: string, data: Partial<ProgramInput>) {
    return this.program.updateProgram(userId, data);
  }

  /**
   * Treinos a partir da ficha semanal, postos no fim da fila do programa
   * (cria o programa com eles, se ainda não existir).
   */
  async createProgramFromSheet(userId: string) {
    const created = await this.workouts.createWorkoutsFromSheet(userId);
    const ids = created.map((w) => String(w._id));
    const current = await this.program.getProgram(userId);
    const program = await this.program.updateProgram(userId, {
      rotation: [...(current?.rotation.map(String) ?? []), ...ids],
    });
    return { workouts: created, program };
  }

  addExerciseToWorkout(userId: string, workoutId: string, data: WorkoutExerciseInput) {
    return this.workouts.addExerciseToWorkout(userId, workoutId, data);
  }

  updateWorkoutExercise(userId: string, workoutId: string, exerciseId: string, data: WorkoutExerciseUpdate) {
    return this.workouts.updateWorkoutExercise(userId, workoutId, exerciseId, data);
  }

  removeWorkoutExercise(userId: string, workoutId: string, exerciseId: string) {
    return this.workouts.removeWorkoutExercise(userId, workoutId, exerciseId);
  }

  setSuggestedWeight(
    userId: string,
    workoutId: string,
    exerciseId: string,
    updates: Array<{ seriesOrder: number; suggestedWeight: number | null }>,
    markAsNew = false,
  ) {
    return this.workouts.setSuggestedWeight(userId, workoutId, exerciseId, updates, markAsNew);
  }

  getHistory(userId: string, range: { from?: string; to?: string } = {}) {
    return this.history.getHistory(userId, range);
  }

  getProgress(userId: string, exerciseId: string) {
    return this.history.getProgress(userId, exerciseId);
  }

  getWeeklySetsByMuscle(userId: string, week?: string) {
    return this.history.getWeeklySetsByMuscle(userId, week);
  }

  // ---- Fase 2e: programa

  getQueue(userId: string, now?: Date) {
    return this.program.getQueue(userId, now);
  }

  getNextInQueue(userId: string, now?: Date) {
    return this.program.getNextInQueue(userId, now);
  }

  getCurrentCycle(userId: string, date?: string) {
    return this.program.getCurrentCycle(userId, date);
  }

  getCutRecommendation(userId: string) {
    return this.program.getCutRecommendation(userId);
  }

  getWeekSummary(userId: string, date?: string) {
    return this.program.getWeekSummary(userId, date);
  }

  getSuggestion(userId: string, exerciseId: string) {
    return this.suggestions.getSuggestion(userId, exerciseId);
  }
}
