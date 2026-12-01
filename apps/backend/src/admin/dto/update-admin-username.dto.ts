import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateAdminUsernameDto {
  @ApiProperty({ example: '@leonardo_dev', minLength: 3, maxLength: 21 })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(21)
  username: string;
}
