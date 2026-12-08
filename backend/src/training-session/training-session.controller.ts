import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateTrainingSessionDto } from './dto/create-training-session.dto';
import { RecordSetDto, UpdateRecordDto } from './dto/record-set.dto';
import { SessionRatingsDto, UpdateTrainingSessionDto } from './dto/update-training-session.dto';
import { TrainingSessionService } from './training-session.service';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@Controller('training-sessions')
@UseGuards(JwtAuthGuard)
export class TrainingSessionController {
  constructor(private readonly trainingSessionService: TrainingSessionService) {}

  @Post()
  async createSession(
    @CurrentUser('id') userId: string,
    @Body() createDto: CreateTrainingSessionDto,
  ) {
    return this.trainingSessionService.createTrainingSession(userId, createDto.date);
  }

  /** 201 para série nova; 200 com duplicate: true quando o clientId já existia. */
  @Post(':sessionId/records')
  async addRecord(
    @CurrentUser('id') userId: string,
    @Param('sessionId', ParseObjectIdPipe) sessionId: string,
    @Body() recordDto: RecordSetDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { session, repRangeAlert, plateauAlert, duplicate } =
      await this.trainingSessionService.addRecordToSession(userId, sessionId, recordDto);
    if (duplicate) res.status(HttpStatus.OK);
    return { session, repRangeAlert, plateauAlert, duplicate };
  }

  @Get('today')
  async getToday(@CurrentUser('id') userId: string) {
    return this.trainingSessionService.getTodaySession(userId);
  }

  @Get(':sessionId')
  async getSession(@CurrentUser('id') userId: string, @Param('sessionId', ParseObjectIdPipe) sessionId: string) {
    return this.trainingSessionService.getTrainingSession(userId, sessionId);
  }

  /**
   * Edição pela fila offline: a série é achada pelo clientId do aparelho.
   * Antes de ':sessionId/records/:recordId' para "by-client" não cair no
   * ParseObjectIdPipe do recordId.
   */
  @Patch(':sessionId/records/by-client/:clientId')
  async updateRecordByClientId(
    @CurrentUser('id') userId: string,
    @Param('sessionId', ParseObjectIdPipe) sessionId: string,
    @Param('clientId') clientId: string,
    @Body() recordDto: UpdateRecordDto,
  ) {
    const { weight, repsCompleted, restTime, durationSec, distanceM } = recordDto;
    return this.trainingSessionService.updateSessionRecord(
      userId,
      sessionId,
      { clientId },
      { weight, repsCompleted, restTime, durationSec, distanceM },
    );
  }

  @Patch(':sessionId/records/:recordId')
  async updateRecord(
    @CurrentUser('id') userId: string,
    @Param('sessionId', ParseObjectIdPipe) sessionId: string,
    @Param('recordId', ParseObjectIdPipe) recordId: string,
    @Body() recordDto: UpdateRecordDto,
  ) {
    const { weight, repsCompleted, restTime, durationSec, distanceM } = recordDto;
    return this.trainingSessionService.updateSessionRecord(userId, sessionId, recordId, {
      weight,
      repsCompleted,
      restTime,
      durationSec,
      distanceM,
    });
  }

  @Delete(':sessionId/records/:recordId')
  async deleteRecord(
    @CurrentUser('id') userId: string,
    @Param('sessionId', ParseObjectIdPipe) sessionId: string,
    @Param('recordId', ParseObjectIdPipe) recordId: string,
  ) {
    return this.trainingSessionService.deleteSessionRecord(userId, sessionId, recordId);
  }

  @Patch(':sessionId/start')
  async startSession(
    @CurrentUser('id') userId: string,
    @Param('sessionId', ParseObjectIdPipe) sessionId: string,
  ) {
    return this.trainingSessionService.startSession(userId, sessionId);
  }

  @Patch(':sessionId/pause')
  async pauseSession(
    @CurrentUser('id') userId: string,
    @Param('sessionId', ParseObjectIdPipe) sessionId: string,
  ) {
    return this.trainingSessionService.pauseSession(userId, sessionId);
  }

  @Patch(':sessionId/complete')
  async completeSession(
    @CurrentUser('id') userId: string,
    @Param('sessionId', ParseObjectIdPipe) sessionId: string,
    @Body() updateDto: UpdateTrainingSessionDto,
  ) {
    const { session, repRangeAlerts } = await this.trainingSessionService.completeSession(
      userId,
      sessionId,
      updateDto.status,
      updateDto.completedAt,
      updateDto.ratings,
    );
    return { session, repRangeAlerts };
  }

  /** Notas de esforço, sono e boxe (0–10), também depois de concluir. */
  @Patch(':sessionId/ratings')
  async updateRatings(
    @CurrentUser('id') userId: string,
    @Param('sessionId', ParseObjectIdPipe) sessionId: string,
    @Body() ratings: SessionRatingsDto,
  ) {
    return this.trainingSessionService.updateRatings(userId, sessionId, ratings);
  }
}
