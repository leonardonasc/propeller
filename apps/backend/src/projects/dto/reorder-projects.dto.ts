import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsString,
} from 'class-validator';

export class ReorderProjectsDto {
  @ApiProperty({ type: [String], example: ['project-id-1', 'project-id-2'] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  ids: string[];

  @ApiProperty({ example: false })
  @IsBoolean()
  archived: boolean;
}
