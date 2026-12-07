import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiProperty,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
} from '@nestjs/common';
import { IsString, IsNotEmpty, MaxLength } from 'class-validator';
import { TasksService } from './tasks.service.js';
import { CreateTaskDto } from './dto/create-task.dto.js';
import { UpdateTaskDto } from './dto/update-task.dto.js';
import { UndoCompleteAllTasksDto } from './dto/undo-complete-all-tasks.dto.js';
import { ArchiveTaskDto } from './dto/archive-task.dto.js';
import { ArchiveColumnTasksDto } from './dto/archive-column-tasks.dto.js';

class CreateTaskCommentDto {
  @ApiProperty({ example: 'Vou revisar essa tarefa ainda hoje.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  content: string;
}

@ApiTags('Tasks')
@ApiCookieAuth('session-cookie')
@Controller('projects/:projectId/tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Post()
  @ApiOperation({ summary: 'Criar tarefa no projeto' })
  @ApiResponse({ status: 404, description: 'Projeto não encontrado.' })
  create(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Body() dto: CreateTaskDto,
  ) {
    return this.tasksService.create(session.user.id, projectId, dto);
  }

  @Post('complete-all')
  @ApiOperation({ summary: 'Concluir todas as tarefas abertas de uma coluna' })
  @ApiQuery({
    name: 'columnId',
    required: true,
    description: 'ID da coluna de origem das tarefas.',
  })
  completeAll(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Query('columnId') columnId: string,
  ) {
    return this.tasksService.completeAll(session.user.id, projectId, columnId);
  }

  @Post('complete-all/undo')
  @ApiOperation({
    summary: 'Desfazer a conclusão em lote dentro de 10 segundos',
  })
  undoCompleteAll(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Body() dto: UndoCompleteAllTasksDto,
  ) {
    return this.tasksService.undoCompleteAll(
      session.user.id,
      projectId,
      dto.completedAt,
      dto.tasks,
    );
  }

  @Post('archive-column')
  @ApiOperation({
    summary: 'Arquivar as tarefas ativas de uma coluna do projeto',
  })
  archiveColumnTasks(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Body() dto: ArchiveColumnTasksDto,
  ) {
    return this.tasksService.archiveColumnTasks(
      session.user.id,
      projectId,
      dto.columnId,
    );
  }

  @Get()
  @ApiOperation({ summary: 'Listar tarefas do projeto' })
  findAll(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
  ) {
    return this.tasksService.findAll(session.user.id, projectId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obter detalhes de uma tarefa específica' })
  findOne(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Param('id') id: string,
  ) {
    return this.tasksService.findOne(session.user.id, projectId, id);
  }

  @Get(':id/comments')
  @ApiOperation({ summary: 'Listar comentários da tarefa' })
  findComments(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Param('id') id: string,
  ) {
    return this.tasksService.findComments(session.user.id, projectId, id);
  }

  @Get(':id/activities')
  @ApiOperation({ summary: 'Listar atividades da tarefa' })
  findActivities(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Param('id') id: string,
  ) {
    return this.tasksService.findActivities(session.user.id, projectId, id);
  }

  @Get(':id/labels')
  @ApiOperation({ summary: 'Listar etiquetas associadas à tarefa' })
  findLabels(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Param('id') id: string,
  ) {
    return this.tasksService.findLabels(session.user.id, projectId, id);
  }

  @Post(':id/labels/:labelId')
  @ApiOperation({ summary: 'Associar etiqueta à tarefa' })
  addLabel(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('labelId') labelId: string,
  ) {
    return this.tasksService.addLabel(session.user.id, projectId, id, labelId);
  }

  @Delete(':id/labels/:labelId')
  @ApiOperation({ summary: 'Remover etiqueta da tarefa' })
  removeLabel(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('labelId') labelId: string,
  ) {
    return this.tasksService.removeLabel(
      session.user.id,
      projectId,
      id,
      labelId,
    );
  }

  @Post(':id/comments')
  @ApiOperation({ summary: 'Adicionar comentário à tarefa' })
  createComment(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() dto: CreateTaskCommentDto,
  ) {
    return this.tasksService.createComment(
      session.user.id,
      projectId,
      id,
      dto.content,
    );
  }

  @Patch(':id/comments/:commentId')
  @ApiOperation({ summary: 'Editar comentário próprio' })
  updateComment(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @Body() dto: CreateTaskCommentDto,
  ) {
    return this.tasksService.updateComment(
      session.user.id,
      projectId,
      id,
      commentId,
      dto.content,
    );
  }

  @Delete(':id/comments/:commentId')
  @ApiOperation({ summary: 'Excluir comentário próprio' })
  deleteComment(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Param('commentId') commentId: string,
  ) {
    return this.tasksService.deleteComment(
      session.user.id,
      projectId,
      id,
      commentId,
    );
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar tarefa' })
  update(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() updateTaskDto: UpdateTaskDto,
  ) {
    return this.tasksService.update(
      session.user.id,
      projectId,
      id,
      updateTaskDto,
    );
  }

  @Patch(':id/archive')
  @ApiOperation({ summary: 'Arquivar ou restaurar tarefa' })
  setArchived(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() dto: ArchiveTaskDto,
  ) {
    return this.tasksService.setArchived(
      session.user.id,
      projectId,
      id,
      dto.archived,
      dto.targetColumnId,
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Excluir tarefa' })
  remove(
    @Session() session: UserSession,
    @Param('projectId') projectId: string,
    @Param('id') id: string,
  ) {
    return this.tasksService.remove(session.user.id, projectId, id);
  }
}
