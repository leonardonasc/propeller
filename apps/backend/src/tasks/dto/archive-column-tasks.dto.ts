import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class ArchiveColumnTasksDto {
  @ApiProperty({
    description: 'ID da coluna cujas tarefas ativas serÃ£o arquivadas.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  columnId: string;
}
