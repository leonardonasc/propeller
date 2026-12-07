import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class ProjectColumnDto {
  @ApiProperty({ example: 'Em revisão', maxLength: 40 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  name: string;

  @ApiPropertyOptional({ example: 'icon-clock', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  iconOptionId?: string | null;

  @ApiPropertyOptional({ example: 'color-blue' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  colorOptionId?: string;
}
