import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateProjectLabelDto {
  @ApiProperty({ example: 'Em revisão', maxLength: 40 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  name: string;

  @ApiProperty({ example: '#3B82F6', pattern: '^#[0-9A-Fa-f]{6}$' })
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/)
  color: string;

  @ApiPropertyOptional({ example: '#FFFFFF', pattern: '^#[0-9A-Fa-f]{6}$' })
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/)
  textColor?: string | null;
}

export class UpdateProjectLabelDto {
  @ApiPropertyOptional({ example: 'Em revisão', maxLength: 40 })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  name?: string;

  @ApiPropertyOptional({ example: '#3B82F6', pattern: '^#[0-9A-Fa-f]{6}$' })
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/)
  color?: string;

  @ApiPropertyOptional({ example: '#FFFFFF', pattern: '^#[0-9A-Fa-f]{6}$' })
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/)
  textColor?: string | null;
}
