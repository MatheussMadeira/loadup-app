import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ExercisesService } from '../exercises.service';
import { SessionCompletedEvent } from '../../training-session/training-session.service';
import { isLoadSet } from '../../training-session/schemas/session-record.schema';

@Injectable()
export class ExerciseSuggestionsSyncListener {
  private readonly logger = new Logger(ExerciseSuggestionsSyncListener.name);

  constructor(private readonly exercisesService: ExercisesService) {}

  @OnEvent('session.completed')
  async handleSessionCompleted(payload: SessionCompletedEvent): Promise<void> {
    // Sessão do modo programa: as sugestões vão para o treino (WorkoutSuggestionsSyncListener).
    if (payload.workoutId) return;
    try {
      await this.exercisesService.syncSuggestionsFromSession(
        payload.userId,
        payload.dayOfWeek,
        // Sugestões de carga/reps só vêm de séries por carga e repetições.
        payload.records.filter(isLoadSet),
      );
    } catch (err) {
      this.logger.error(
        'Failed to sync suggested weights from completed session',
        (err as Error).message,
      );
    }
  }
}
