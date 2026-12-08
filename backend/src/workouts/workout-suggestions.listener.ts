import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { isLoadSet } from '../training-session/schemas/session-record.schema';
import type { SessionCompletedEvent } from '../training-session/training-session.service';
import { WorkoutsService } from './workouts.service';

/** Sessão do modo programa concluída: as sugestões vão para o treino (não para a ficha). */
@Injectable()
export class WorkoutSuggestionsSyncListener {
  private readonly logger = new Logger(WorkoutSuggestionsSyncListener.name);

  constructor(private readonly workouts: WorkoutsService) {}

  @OnEvent('session.completed')
  async handleSessionCompleted(payload: SessionCompletedEvent): Promise<void> {
    if (!payload.workoutId) return;
    try {
      await this.workouts.syncSuggestionsFromSession(
        payload.userId,
        payload.workoutId,
        payload.records.filter(isLoadSet),
      );
    } catch (err) {
      this.logger.error('Failed to sync workout suggestions', (err as Error).message);
    }
  }
}
