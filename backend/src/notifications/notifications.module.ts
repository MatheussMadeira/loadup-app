import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { PushJob, PushJobSchema } from './push-job.schema';

@Module({
  imports: [ConfigModule, MongooseModule.forFeature([{ name: PushJob.name, schema: PushJobSchema }])],
  controllers: [NotificationsController],
  providers: [NotificationsService],
})
export class NotificationsModule {}
