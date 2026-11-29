import { Module } from '@nestjs/common';

import { DatabaseModule } from '../database/database.module.js';

import { ChangelogController } from './changelog.controller.js';
import { ChangelogService } from './changelog.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [ChangelogController],
  providers: [ChangelogService],
})
export class ChangelogModule {}
