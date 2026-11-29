import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

export class BulkProjectArchiveDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  ids: string[];

  @IsBoolean()
  archived: boolean;

  @IsOptional()
  @IsBoolean()
  sourceArchived?: boolean;
}

export class BulkProjectIdsDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  ids: string[];

  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}

export class RestoreProjectReferenceDto {
  @IsString()
  id: string;

  @IsDateString()
  deletedAt: string;
}

export class RestoreProjectsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => RestoreProjectReferenceDto)
  projects: RestoreProjectReferenceDto[];
}
