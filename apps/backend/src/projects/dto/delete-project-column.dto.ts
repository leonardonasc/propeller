import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class DeleteProjectColumnDto {
  @ApiPropertyOptional({ enum: ['move', 'archive'] })
  @IsOptional()
  @IsIn(['move', 'archive'])
  strategy?: 'move' | 'archive';

  @ApiPropertyOptional({
    description: 'Destino das tarefas quando strategy=move.',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  targetColumnId?: string;

  @ApiPropertyOptional({
    minimum: 0,
    description: 'Quantidade de tarefas ativas vista pelo cliente.',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  expectedTaskCount?: number;
}
