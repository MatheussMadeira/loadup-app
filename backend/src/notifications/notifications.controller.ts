import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { CancelPushDto } from './dto/cancel-push.dto';
import { SchedulePushDto } from './dto/schedule-push.dto';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly svc: NotificationsService) {}

  @Get('vapid-public-key')
  getKey() {
    return { publicKey: this.svc.getPublicKey() };
  }

  @Post('schedule')
  async schedule(@CurrentUser('id') userId: string, @Body() dto: SchedulePushDto) {
    await this.svc.schedulePush(userId, dto.subscription, dto.delaySeconds);
    return { scheduled: true };
  }

  @Post('cancel')
  async cancel(@CurrentUser('id') userId: string, @Body() dto: CancelPushDto) {
    await this.svc.cancelPush(userId, dto.endpoint);
    return { cancelled: true };
  }
}
