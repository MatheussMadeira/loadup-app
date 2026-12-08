import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import {
  DateQueryDto,
  ListRangeQueryDto,
  LogActivityDto,
  SetProgramActiveDto,
  StartProgramSessionDto,
  UpsertProgramDto,
} from './dto/program.dto';
import { ProgramService } from './program.service';
import { SuggestionService } from './suggestion.service';

@Controller('program')
@UseGuards(JwtAuthGuard)
export class ProgramController {
  constructor(private readonly program: ProgramService) {}

  /** { program: null } = modo programa nunca configurado (ficha semanal). */
  @Get()
  async get(@CurrentUser('id') userId: string) {
    return { program: await this.program.getProgram(userId) };
  }

  @Put()
  upsert(@CurrentUser('id') userId: string, @Body() body: UpsertProgramDto) {
    return this.program.upsertProgram(userId, body);
  }

  @Patch('active')
  setActive(@CurrentUser('id') userId: string, @Body() body: SetProgramActiveDto) {
    return this.program.setActive(userId, body.active);
  }

  @Get('next')
  next(@CurrentUser('id') userId: string) {
    return this.program.getNext(userId);
  }

  /** Fase 2e: estado de cada treino (feito, próximo, bloqueado, opcional, pendente). */
  @Get('queue')
  queue(@CurrentUser('id') userId: string) {
    return this.program.getQueue(userId);
  }

  @Get('queue/next')
  nextInQueue(@CurrentUser('id') userId: string) {
    return this.program.getNextInQueue(userId);
  }

  @Get('cycle')
  cycle(@CurrentUser('id') userId: string, @Query() query: DateQueryDto) {
    return this.program.getCurrentCycle(userId, query.date);
  }

  @Get('cut-recommendation')
  cut(@CurrentUser('id') userId: string) {
    return this.program.getCutRecommendation(userId);
  }

  /** Funciona também sem programa (meta padrão 3). */
  @Get('week')
  week(@CurrentUser('id') userId: string, @Query() query: DateQueryDto) {
    return this.program.getWeekSummary(userId, query.date);
  }

  @Post('sessions')
  start(@CurrentUser('id') userId: string, @Body() body: StartProgramSessionDto) {
    return this.program.startSession(userId, body.workoutId, { clientId: body.clientId, date: body.date });
  }
}

@Controller('activities')
@UseGuards(JwtAuthGuard)
export class ActivitiesController {
  constructor(private readonly program: ProgramService) {}

  @Get()
  list(@CurrentUser('id') userId: string, @Query() query: ListRangeQueryDto) {
    return this.program.listActivities(userId, query.from, query.to);
  }

  /** Idempotente: o mesmo tipo no mesmo dia devolve o registro que já existe. */
  @Post()
  log(@CurrentUser('id') userId: string, @Body() body: LogActivityDto) {
    return this.program.logActivity(userId, body.type, body.date);
  }

  @Delete(':activityId')
  remove(@CurrentUser('id') userId: string, @Param('activityId') activityId: string) {
    return this.program.deleteActivity(userId, activityId);
  }
}

@Controller('suggestions')
@UseGuards(JwtAuthGuard)
export class SuggestionsController {
  constructor(private readonly suggestions: SuggestionService) {}

  /** Fase 2e: "Última vez: 24 kg × 6 · subir para 26" (exerciseId do catálogo ou personalizado). */
  @Get(':exerciseId')
  get(@CurrentUser('id') userId: string, @Param('exerciseId') exerciseId: string) {
    return this.suggestions.getSuggestion(userId, exerciseId);
  }
}
