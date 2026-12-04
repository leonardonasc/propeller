import { ApiProperty } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsString, MaxLength } from 'class-validator';

export class BulkMoveTasksDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  taskIds: string[];

  @ApiProperty({ example: 'in_progress', maxLength: 100 })
  @IsString()
  @MaxLength(100)
  targetColumnId: string;
}
