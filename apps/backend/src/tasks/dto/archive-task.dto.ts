import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class ArchiveTaskDto {
  @ApiProperty({ description: 'Se a tarefa deve ficar arquivada.' })
  @IsBoolean()
  archived: boolean;

  @ApiProperty({
    required: false,
    description:
      'Coluna ativa de destino ao restaurar uma tarefa cuja coluna original foi excluída.',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  targetColumnId?: string;
}
