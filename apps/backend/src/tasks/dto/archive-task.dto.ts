import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class ArchiveTaskDto {
  @ApiProperty({ description: 'Se a tarefa deve ficar arquivada.' })
  @IsBoolean()
  archived: boolean;
}
