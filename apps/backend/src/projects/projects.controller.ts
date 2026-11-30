import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';

import { ProjectsService } from './projects.service.js';
import { CreateProjectDto } from './dto/create-project.dto.js';
import { ProjectColumnDto } from './dto/project-column.dto.js';
import { ReorderProjectColumnsDto } from './dto/reorder-project-columns.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';
import { ReorderProjectsDto } from './dto/reorder-projects.dto.js';
import {
  BulkProjectArchiveDto,
  BulkProjectIdsDto,
  RestoreProjectsDto,
} from './dto/bulk-projects.dto.js';
import { ApiCookieAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('Projects')
@ApiCookieAuth('session-cookie')
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Post()
  @ApiOperation({ summary: 'Criar projeto para a conta atual' })
  @ApiResponse({ status: 201, description: 'Projeto criado.' })
  @ApiResponse({ status: 403, description: 'O plano Free permite até 2 projetos ativos.' })
  create(
    @Session() session: UserSession,
    @Body() dto: CreateProjectDto,
  ) {
    return this.projectsService.create(session.user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar projetos da conta atual' })
  @ApiResponse({ status: 200, description: 'Projetos com suas tarefas; use archived=true para projetos arquivados.' })
  @ApiQuery({ name: 'archived', required: false, type: Boolean, description: 'Quando true, retorna apenas projetos arquivados.' })
  findAll(@Session() session: UserSession, @Query('archived') archived?: string) {
    return this.projectsService.findAll(session.user.id, archived === 'true');
  }

  @Get('count')
  @ApiOperation({ summary: 'Contar os projetos ativos da conta atual' })
  @ApiResponse({ status: 200, description: 'Quantidade de projetos ativos.' })
  countActive(@Session() session: UserSession) {
    return this.projectsService.countActive(session.user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obter projeto e tarefas por ID' })
  @ApiResponse({ status: 404, description: 'Projeto não encontrado.' })
  findOne(
    @Session() session: UserSession,
    @Param('id') id: string,
  ) {
    return this.projectsService.findOne(session.user.id, id);
  }

  @Patch('order')
  @ApiOperation({ summary: 'Salvar a ordem personalizada dos projetos' })
  reorder(
    @Session() session: UserSession,
    @Body() dto: ReorderProjectsDto,
  ) {
    return this.projectsService.reorder(session.user.id, dto.ids, dto.archived);
  }

  @Patch('bulk-archive')
  @ApiOperation({ summary: 'Arquivar ou restaurar vários projetos' })
  archiveMany(
    @Session() session: UserSession,
    @Body() dto: BulkProjectArchiveDto,
  ) {
    return this.projectsService.archiveMany(
      session.user.id,
      dto.ids,
      dto.sourceArchived,
      dto.archived,
    );
  }

  @Post('restore')
  @ApiOperation({ summary: 'Restaurar projetos excluídos dentro de 10 segundos' })
  restoreMany(
    @Session() session: UserSession,
    @Body() dto: RestoreProjectsDto,
  ) {
    return this.projectsService.restoreMany(session.user.id, dto.projects);
  }

  @Post('bulk-delete')
  @ApiOperation({ summary: 'Excluir vários projetos com período de restauração de 10 segundos' })
  removeMany(
    @Session() session: UserSession,
    @Body() dto: BulkProjectIdsDto,
  ) {
    return this.projectsService.removeMany(session.user.id, dto.ids, dto.archived);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar ou arquivar projeto' })
  @ApiResponse({ status: 404, description: 'Projeto não encontrado.' })
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projectsService.update(
      session.user.id,
      id,
      dto,
    );
  }

  @Post(':id/columns')
  @ApiOperation({ summary: 'Adicionar coluna personalizada ao projeto' })
  @ApiResponse({ status: 403, description: 'Limite de colunas do plano atingido.' })
  createColumn(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: ProjectColumnDto,
  ) {
    return this.projectsService.createColumn(session.user.id, id, dto);
  }

  @Patch(':id/columns/order')
  @ApiOperation({ summary: 'Reordenar as colunas do projeto' })
  reorderColumns(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: ReorderProjectColumnsDto,
  ) {
    return this.projectsService.reorderColumns(session.user.id, id, dto.ids);
  }

  @Patch(':id/columns/:columnId')
  @ApiOperation({ summary: 'Renomear coluna do projeto' })
  @ApiResponse({ status: 404, description: 'Projeto ou coluna não encontrado.' })
  renameColumn(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('columnId') columnId: string,
    @Body() dto: ProjectColumnDto,
  ) {
    return this.projectsService.renameColumn(
      session.user.id,
      id,
      columnId,
      dto,
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Excluir projeto' })
  @ApiResponse({ status: 404, description: 'Projeto não encontrado.' })
  remove(
    @Session() session: UserSession,
    @Param('id') id: string,
  ) {
    return this.projectsService.remove(session.user.id, id);
  }
}
