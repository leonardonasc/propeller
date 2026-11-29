import { PartialType } from '@nestjs/swagger';
import { CreateChangelogDto } from './create-changelog.dto.js';

export class UpdateChangelogDto extends PartialType(CreateChangelogDto) {}
