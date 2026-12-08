import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { CoachChatDto, CoachHistoryQueryDto } from './ai.dto';
import { AiService } from './ai.service';

/**
 * Coach com IA (fase 4). POST /ai/chat responde em text/event-stream: uma
 * linha `data: {json}` por evento (meta, tool, delta, proposal, done, error).
 * Sem chave: 503 ai_not_configured; limite diário: 429 ai_daily_limit (JSON,
 * antes do stream).
 */
@Controller('ai')
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Get('status')
  status(@CurrentUser('id') userId: string) {
    return this.ai.status(userId);
  }

  @Get('messages')
  messages(@CurrentUser('id') userId: string, @Query() query: CoachHistoryQueryDto) {
    return this.ai.history(userId, query.limit ?? 30);
  }

  @Delete('messages')
  clear(@CurrentUser('id') userId: string) {
    return this.ai.clear(userId);
  }

  @Post('chat')
  async chat(@CurrentUser('id') userId: string, @Body() body: CoachChatDto, @Res() res: Response) {
    const abort = new AbortController();
    const events = await this.ai.startChat(userId, body, abort.signal);
    // 'close' da resposta (não da requisição): o cliente saiu antes do fim.
    res.on('close', () => {
      if (!res.writableFinished) abort.abort();
    });

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    try {
      for await (const event of events) {
        if (abort.signal.aborted) break;
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }
    } catch {
      if (!abort.signal.aborted)
        res.write(
          `data: ${JSON.stringify({ type: 'error', code: 'provider_error', message: 'Erro ao responder. Tente de novo.' })}\n\n`,
        );
    } finally {
      res.end();
    }
  }

  @Post('proposals/:messageId/confirm')
  @HttpCode(200)
  confirm(@CurrentUser('id') userId: string, @Param('messageId') messageId: string) {
    return this.ai.confirmProposal(userId, messageId);
  }

  @Post('proposals/:messageId/keep')
  @HttpCode(200)
  keep(@CurrentUser('id') userId: string, @Param('messageId') messageId: string) {
    return this.ai.keepProposal(userId, messageId);
  }
}
