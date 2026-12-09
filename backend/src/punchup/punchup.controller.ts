import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { TrainingDomainService } from '../training-domain/training-domain.service';
import {
  CompletePunchupSessionDto,
  GlossaryVideoDto,
  GymBoxingDto,
  PrecheckQueryDto,
  PunchupPainDto,
  PunchupRangeQueryDto,
  RoundTemplateDto,
  StartPunchupSessionDto,
  TEMPLATE_ID,
  UpdatePunchupSessionDto,
  UpdatePunchupSettingsDto,
} from './punchup.dto';

const CLIENT_ID = /^[A-Za-z0-9_:.-]{6,80}$/;
const SLUG = /^[a-z0-9-]{2,40}$/;

function param(value: string, pattern: RegExp, name: string) {
  if (!pattern.test(value))
    throw new BadRequestException({ code: 'INVALID_PARAM', message: `${name} inválido` });
  return value;
}

/**
 * PunchUp (fase P1). Leitura para o app guardar em cache (conteúdo,
 * progresso), sessões pela fila offline (início, dor, conclusão por
 * clientId) e boxe na academia. Detalhes em docs/domain-service.md.
 */
@Controller('punchup')
@UseGuards(JwtAuthGuard)
export class PunchupController {
  constructor(private readonly domain: TrainingDomainService) {}

  /** Sessões, modelos de round, glossário e conquistas (o app guarda para treinar offline). */
  @Get('content')
  content(@CurrentUser('id') userId: string, @Query('v') v?: string) {
    // v=2 (app da P4): tipos de segmento footwork/defense, biblioteca e cadência. Sem v: formato da P2.
    return this.domain.getPunchupContent(userId, v === '2' ? 2 : 1);
  }

  /** Hub e Trilha: nível, XP, prova, próxima sessão, conquistas, semana de boxe, configurações. */
  @Get('progress')
  progress(@CurrentUser('id') userId: string) {
    return this.domain.getPunchupProgress(userId);
  }

  /** Avisos do "Antes do treino" (dias de boxe, véspera de perna, duas no dia) e se sugere a versão curta. */
  @Get('precheck')
  precheck(@CurrentUser('id') userId: string, @Query() query: PrecheckQueryDto) {
    return this.domain.getPunchupPrecheck(
      userId,
      query.slug,
      query.short === 'true' || query.short === '1',
    );
  }

  @Patch('settings')
  settings(@CurrentUser('id') userId: string, @Body() body: UpdatePunchupSettingsDto) {
    return this.domain.updatePunchupSettings(userId, body);
  }

  @Get('history')
  history(@CurrentUser('id') userId: string, @Query() query: PunchupRangeQueryDto) {
    return this.domain.getPunchupHistory(userId, query);
  }

  @Post('sessions')
  start(@CurrentUser('id') userId: string, @Body() body: StartPunchupSessionDto) {
    const { clientId, ...choice } = body;
    return this.domain.startPunchupSession(userId, clientId, choice);
  }

  @Post('sessions/:clientId/pain')
  pain(
    @CurrentUser('id') userId: string,
    @Param('clientId') clientId: string,
    @Body() body: PunchupPainDto,
  ) {
    return this.domain.reportPunchupPain(userId, param(clientId, CLIENT_ID, 'clientId'), body);
  }

  @Post('sessions/:clientId/complete')
  complete(
    @CurrentUser('id') userId: string,
    @Param('clientId') clientId: string,
    @Body() body: CompletePunchupSessionDto,
  ) {
    return this.domain.completePunchupSession(userId, param(clientId, CLIENT_ID, 'clientId'), body);
  }

  @Post('gym')
  gym(@CurrentUser('id') userId: string, @Body() body: GymBoxingDto) {
    return this.domain.logGymBoxing(userId, body);
  }

  /** Editor de round do app (o treinador usa o MCP). */
  @Put('round-templates/:templateId')
  upsertTemplate(
    @CurrentUser('id') userId: string,
    @Param('templateId') templateId: string,
    @Body() body: RoundTemplateDto,
  ) {
    return this.domain.upsertRoundTemplate(
      userId,
      param(templateId, TEMPLATE_ID, 'templateId'),
      body,
      'app',
    );
  }

  @Delete('round-templates/:templateId')
  deleteTemplate(@CurrentUser('id') userId: string, @Param('templateId') templateId: string) {
    return this.domain.deleteRoundTemplate(userId, param(templateId, TEMPLATE_ID, 'templateId'));
  }

  /** Editor de round: aplica um modelo a rounds da sessão (blocks) ou volta ao conteúdo base (reset). */
  @Patch('content/sessions/:slug')
  updateSession(
    @CurrentUser('id') userId: string,
    @Param('slug') slug: string,
    @Body() body: UpdatePunchupSessionDto,
  ) {
    return this.domain.updatePunchupSession(userId, param(slug, SLUG, 'slug'), body, 'app');
  }

  @Put('glossary/:itemId/video')
  video(
    @CurrentUser('id') userId: string,
    @Param('itemId') itemId: string,
    @Body() body: GlossaryVideoDto,
  ) {
    return this.domain.setGlossaryVideo(
      userId,
      param(itemId, /^[a-z0-9-]{2,60}$/, 'itemId'),
      body.url,
    );
  }
}
