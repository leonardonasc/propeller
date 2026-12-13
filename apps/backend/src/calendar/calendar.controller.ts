import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { Public, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { timingSafeEqual } from 'node:crypto';
import {
  IsBoolean,
  IsHexColor,
  IsIn,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CalendarService } from './calendar.service.js';

class EventDto {
  @ApiProperty({ example: 'Revisão do projeto' })
  @IsString()
  @MaxLength(160)
  title: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;
  @ApiProperty({ type: String, format: 'date-time' })
  @IsISO8601()
  startsAt: string;
  @ApiProperty({ type: String, format: 'date-time' })
  @IsISO8601()
  endsAt: string;
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  allDay?: boolean;
  @ApiPropertyOptional({ enum: ['personal', 'shared'] })
  @IsOptional()
  @IsIn(['personal', 'shared'])
  visibility?: 'personal' | 'shared';
  @ApiPropertyOptional() @IsOptional() @IsString() projectId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() categoryId?: string | null;
  @ApiPropertyOptional({ enum: [0, 5, 10, 15, 30, 60, 1440] })
  @IsOptional()
  @IsInt()
  @IsIn([0, 5, 10, 15, 30, 60, 1440])
  reminderMinutes?: number | null;
}
class UpdateEventDto extends PartialType(EventDto) {}

class CategoryDto {
  @ApiProperty({ example: 'Estudos' }) @IsString() @MaxLength(40) name: string;
  @ApiProperty({ example: '#856A4C' }) @IsHexColor() color: string;
}

class ReminderDto {
  @ApiPropertyOptional({ enum: [0, 5, 10, 15, 30, 60, 1440], nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1440)
  minutesBefore: number | null;
}

class CategoryAssignmentDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  categoryId: string | null;
}

@ApiTags('Agenda')
@ApiCookieAuth('session-cookie')
@Controller('calendar')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  @Get('events')
  @ApiOperation({ summary: 'Listar eventos permitidos em um intervalo' })
  @ApiQuery({ name: 'from', required: false, type: String })
  @ApiQuery({ name: 'to', required: false, type: String })
  list(
    @Session() session: UserSession,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.calendar.list(session.user.id, from, to);
  }

  @Post('events')
  @ApiOperation({ summary: 'Criar evento pessoal ou compartilhado' })
  create(@Session() session: UserSession, @Body() dto: EventDto) {
    return this.calendar.create(session.user.id, dto);
  }

  @Patch('events/:id')
  @ApiOperation({ summary: 'Editar evento que o usuário pode gerenciar' })
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateEventDto,
  ) {
    return this.calendar.update(session.user.id, id, dto);
  }

  @Delete('events/:id')
  @ApiOperation({ summary: 'Excluir evento que o usuário pode gerenciar' })
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.calendar.remove(session.user.id, id);
  }

  @Get('categories')
  categories(@Session() session: UserSession) {
    return this.calendar.categories(session.user.id);
  }

  @Post('categories')
  createCategory(@Session() session: UserSession, @Body() dto: CategoryDto) {
    return this.calendar.createCategory(session.user.id, dto.name, dto.color);
  }

  @Patch('categories/:id')
  updateCategory(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: CategoryDto,
  ) {
    return this.calendar.updateCategory(
      session.user.id,
      id,
      dto.name,
      dto.color,
    );
  }

  @Delete('categories/:id')
  removeCategory(@Session() session: UserSession, @Param('id') id: string) {
    return this.calendar.removeCategory(session.user.id, id);
  }

  @Patch('events/:id/reminder')
  setReminder(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: ReminderDto,
  ) {
    return this.calendar.setReminder(
      session.user.id,
      id,
      dto.minutesBefore ?? null,
    );
  }

  @Patch('events/:id/category')
  setCategory(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: CategoryAssignmentDto,
  ) {
    return this.calendar.setCategory(
      session.user.id,
      id,
      dto.categoryId ?? null,
    );
  }

  @Get('projects')
  projects(@Session() session: UserSession) {
    return this.calendar.projectsList(session.user.id);
  }

  @Post('events/reminders/process')
  @Public()
  @ApiOperation({ summary: 'Processar lembretes persistidos da Agenda' })
  processReminders(
    @Headers('x-agenda-reminder-secret') suppliedSecret?: string,
  ) {
    const expectedSecret = process.env.AGENDA_REMINDER_CRON_SECRET;
    const supplied = Buffer.from(suppliedSecret ?? '');
    const expected = Buffer.from(expectedSecret ?? '');
    if (
      !expected.length ||
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected)
    ) {
      throw new ForbiddenException();
    }
    return this.calendar.processDueReminders();
  }
}
