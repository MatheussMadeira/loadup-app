import { Injectable } from '@nestjs/common';
import {
  ExerciseCatalogService,
  CustomExerciseInput,
} from '../exercise-catalog/exercise-catalog.service';
import { HistoryService } from '../progression/history.service';
import { ProgramInput, ProgramService } from '../program/program.service';
import { SuggestionService } from '../program/suggestion.service';
import type { PunchupLevel } from '../punchup/content';
import {
  CompleteInput,
  EditorVia,
  LibraryItemInput,
  GymBoxingInput,
  PunchupService,
  SessionChoice,
  SessionUpdateInput,
  SettingsInput,
  TemplateInput,
} from '../punchup/punchup.service';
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
    private readonly punchup: PunchupService,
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
  replaceWorkoutExercise(
    userId: string,
    workoutId: string,
    exerciseId: string,
    data: ReplaceExerciseInput,
  ) {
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

  updateWorkoutExercise(
    userId: string,
    workoutId: string,
    exerciseId: string,
    data: WorkoutExerciseUpdate,
  ) {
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

  // ---- Fase P: PunchUp (módulo de boxe)

  getPunchupContent(userId: string, version = 2) {
    return this.punchup.getContent(userId, version);
  }

  getPunchupLibrary(
    userId: string,
    filter: { kind?: 'combo' | 'drill' | 'defense'; level?: PunchupLevel } = {},
  ) {
    return this.punchup.getLibrary(userId, filter);
  }

  upsertPunchupLibraryItem(userId: string, input: LibraryItemInput, via: EditorVia = 'claude') {
    return this.punchup.upsertLibraryItem(userId, input, via);
  }

  setPunchupLibraryItemActive(
    userId: string,
    kind: 'combo' | 'drill' | 'defense',
    itemId: string,
    active: boolean,
    via: EditorVia = 'claude',
  ) {
    return this.punchup.setLibraryItemActive(userId, kind, itemId, active, via);
  }

  setPunchupLevelCadence(
    userId: string,
    level: PunchupLevel,
    minSec: number | null,
    maxSec: number | null,
  ) {
    return this.punchup.setLevelCadence(userId, level, minSec, maxSec);
  }

  listPunchupSessions(userId: string, level?: PunchupLevel) {
    return this.punchup.listSessions(userId, level);
  }

  getPunchupSession(userId: string, slug: string) {
    return this.punchup.getSession(userId, slug);
  }

  listRoundTemplates(userId: string) {
    return this.punchup.listTemplates(userId);
  }

  getPunchupGlossary(userId: string) {
    return this.punchup.getGlossary(userId);
  }

  getPunchupProgress(userId: string) {
    return this.punchup.getProgress(userId);
  }

  /** Para o Coach: null se o usuário nunca abriu o PunchUp (não cria o perfil). */
  async getPunchupProgressIfStarted(userId: string) {
    return (await this.punchup.hasProfile(userId)) ? this.punchup.getProgress(userId) : null;
  }

  getPunchupHistory(userId: string, range: { from?: string; to?: string } = {}) {
    return this.punchup.listHistory(userId, range);
  }

  getPunchupPrecheck(userId: string, slug: string, short: boolean) {
    return this.punchup.precheck(userId, slug, short);
  }

  updatePunchupSettings(userId: string, data: SettingsInput) {
    return this.punchup.updateSettings(userId, data);
  }

  startPunchupSession(userId: string, clientId: string, choice: SessionChoice) {
    return this.punchup.startSession(userId, clientId, choice);
  }

  reportPunchupPain(
    userId: string,
    clientId: string,
    data: { outcome: 'stopped' | 'discomfort'; at?: string; note?: string },
  ) {
    return this.punchup.reportPain(userId, clientId, data);
  }

  completePunchupSession(userId: string, clientId: string, data: CompleteInput) {
    return this.punchup.completeSession(userId, clientId, data);
  }

  /** Boxe na academia: completa o mesmo dia de boxe do "fiz boxe hoje", com os detalhes e o XP. */
  logGymBoxing(userId: string, data: GymBoxingInput) {
    return this.punchup.logGymBoxing(userId, data);
  }

  upsertRoundTemplate(userId: string, templateId: string, data: TemplateInput, via: EditorVia) {
    return this.punchup.upsertRoundTemplate(userId, templateId, data, via);
  }

  deleteRoundTemplate(userId: string, templateId: string) {
    return this.punchup.deleteRoundTemplate(userId, templateId);
  }

  updatePunchupSession(userId: string, slug: string, data: SessionUpdateInput, via: EditorVia) {
    return this.punchup.updateSession(userId, slug, data, via);
  }

  setPunchupCoachNote(userId: string, slug: string, text: string, via: EditorVia = 'claude') {
    return this.punchup.setCoachNote(userId, slug, text, via);
  }

  setGlossaryVideo(userId: string, itemId: string, url: string) {
    return this.punchup.setGlossaryVideo(userId, itemId, url);
  }

  setExtraPunch(userId: string, data: { number: number; name?: string; description?: string }) {
    return this.punchup.setExtraPunch(userId, data);
  }
}
