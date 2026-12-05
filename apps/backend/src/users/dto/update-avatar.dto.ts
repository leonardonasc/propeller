import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

export class UpdateAvatarDto {
  @ApiProperty({
    description:
      'URL HTTPS da imagem; envie uma string vazia para remover a foto',
    example: 'https://example.com/avatar.png',
    maxLength: 2048,
  })
  @IsString()
  @MaxLength(2048)
  url: string;
}
