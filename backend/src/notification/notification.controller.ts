import { Controller, Get, Patch, Param, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { NotificationService } from './notification.service';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  async getAll(@CurrentUser('id') userId: string, @Query('include') include?: string) {
    return this.notificationService.getForUser(userId, include === 'rep_range');
  }

  @Get('unread-count')
  async getUnreadCount(@CurrentUser('id') userId: string, @Query('include') include?: string) {
    const count = await this.notificationService.getUnreadCount(userId, include === 'rep_range');
    return { count };
  }

  @Patch(':id/read')
  async markAsRead(@CurrentUser('id') userId: string, @Param('id', ParseObjectIdPipe) notificationId: string) {
    return this.notificationService.markAsRead(userId, notificationId);
  }

  @Patch('read-all')
  async markAllAsRead(@CurrentUser('id') userId: string) {
    return this.notificationService.markAllAsRead(userId);
  }
}
