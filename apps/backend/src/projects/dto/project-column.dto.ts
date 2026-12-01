import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class ProjectColumnDto {
  @ApiProperty({ example: 'Em revisão', maxLength: 40 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  name: string;

  @ApiPropertyOptional({ example: 'icon-clock' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  iconOptionId?: string;

  @ApiPropertyOptional({ example: 'color-blue' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  colorOptionId?: string;
}
