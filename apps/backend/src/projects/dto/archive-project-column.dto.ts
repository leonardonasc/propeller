import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class ArchiveProjectColumnDto {
  @ApiProperty({ description: 'Se a coluna deve ficar arquivada.' })
  @IsBoolean()
  archived: boolean;
}
