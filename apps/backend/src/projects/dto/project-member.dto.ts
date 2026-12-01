import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsString, MaxLength } from 'class-validator';

export class InviteProjectMemberDto {
  @ApiProperty({ example: 'member@example.com', maxLength: 254 })
  @IsString()
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class RespondProjectInvitationDto {
  @ApiProperty({ enum: ['accepted', 'declined'] })
  @IsString()
  @IsIn(['accepted', 'declined'])
  response: 'accepted' | 'declined';
}
