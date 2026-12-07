import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateProjectColumnColorDto {
  @ApiProperty({ example: false })
  @IsBoolean()
  enabled: boolean;
}
