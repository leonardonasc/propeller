import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateProjectColumnOptionDto {
  @ApiProperty({ example: false })
  @IsBoolean()
  enabled: boolean;
}
