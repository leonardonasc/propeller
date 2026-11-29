import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class CompletedTaskSnapshotDto {
  @IsString()
  @IsNotEmpty()
  id: string;

  @IsString()
  @IsNotEmpty()
  previousStatus: string;

  @IsInt()
  @Min(0)
  previousPosition: number;
}

export class UndoCompleteAllTasksDto {
  @IsDateString()
  completedAt: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CompletedTaskSnapshotDto)
  tasks: CompletedTaskSnapshotDto[];
}
