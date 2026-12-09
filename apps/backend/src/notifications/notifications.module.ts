import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';
import { RealtimePublisherService } from '../realtime/realtime-publisher.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, RealtimePublisherService],
  exports: [NotificationsService, RealtimePublisherService],
})
export class NotificationsModule {}
