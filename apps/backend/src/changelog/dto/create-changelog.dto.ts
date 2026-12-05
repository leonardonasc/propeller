import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class CreateChangelogDto {
  @ApiProperty({ example: 'Novas colunas personalizadas', maxLength: 120 })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(120)
  title: string;

  @ApiProperty({
    example: 'Agora você pode adaptar as etapas do projeto.',
    maxLength: 10000,
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(10000)
  content: string;
}
