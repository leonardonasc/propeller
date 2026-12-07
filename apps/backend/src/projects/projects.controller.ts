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
import { ArchiveProjectColumnDto } from './dto/archive-project-column.dto.js';
import { ReorderProjectColumnsDto } from './dto/reorder-project-columns.dto.js';
import { DeleteProjectColumnDto } from './dto/delete-project-column.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';
import { ReorderProjectsDto } from './dto/reorder-projects.dto.js';
import {
  CreateProjectLabelDto,
  UpdateProjectLabelDto,
} from './dto/project-label.dto.js';
import {
  InviteProjectMemberDto,
  RespondProjectInvitationDto,
} from './dto/project-member.dto.js';
import {
  BulkProjectArchiveDto,
  BulkProjectIdsDto,
  RestoreProjectsDto,
} from './dto/bulk-projects.dto.js';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

@ApiTags('Projects')
@ApiCookieAuth('session-cookie')
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Post()
  @ApiOperation({ summary: 'Criar projeto para a conta atual' })
  @ApiResponse({ status: 201, description: 'Projeto criado.' })
  @ApiResponse({
    status: 403,
    description: 'O plano Free permite até 2 projetos ativos.',
  })
  create(@Session() session: UserSession, @Body() dto: CreateProjectDto) {
    return this.projectsService.create(session.user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar projetos da conta atual' })
  @ApiResponse({
    status: 200,
    description:
      'Projetos com suas tarefas; use archived=true para projetos arquivados.',
  })
  @ApiQuery({
    name: 'archived',
    required: false,
    type: Boolean,
    description: 'Quando true, retorna apenas projetos arquivados.',
  })
  findAll(
    @Session() session: UserSession,
    @Query('archived') archived?: string,
  ) {
    return this.projectsService.findAll(session.user.id, archived === 'true');
  }

  @Get('count')
  @ApiOperation({ summary: 'Contar os projetos ativos da conta atual' })
  @ApiResponse({ status: 200, description: 'Quantidade de projetos ativos.' })
  countActive(@Session() session: UserSession) {
    return this.projectsService.countActive(session.user.id);
  }

  @Get('column-options')
  @ApiOperation({
    summary: 'Listar opções globais de ícones e cores das colunas',
  })
  findColumnOptions() {
    return this.projectsService.findColumnOptions();
  }

  @Get('invitations/:invitationId')
  @ApiOperation({ summary: 'Obter os dados de um convite recebido' })
  @ApiResponse({
    status: 404,
    description: 'Convite não encontrado para esta conta.',
  })
  findInvitation(
    @Session() session: UserSession,
    @Param('invitationId') invitationId: string,
  ) {
    return this.projectsService.findInvitation(session.user.id, invitationId);
  }

  @Post('invitations/:invitationId/respond')
  @ApiOperation({ summary: 'Aceitar ou recusar um convite de projeto' })
  @ApiResponse({
    status: 409,
    description: 'O convite já foi respondido ou não está mais disponível.',
  })
  respondInvitation(
    @Session() session: UserSession,
    @Param('invitationId') invitationId: string,
    @Body() dto: RespondProjectInvitationDto | undefined,
  ) {
    return this.projectsService.respondInvitation(
      session.user.id,
      invitationId,
      dto?.response,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obter projeto e tarefas por ID' })
  @ApiResponse({ status: 404, description: 'Projeto não encontrado.' })
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.projectsService.findOne(session.user.id, id);
  }

  @Get(':id/members')
  @ApiOperation({
    summary: 'Listar proprietário, membros e convites pendentes do projeto',
  })
  listMembers(@Session() session: UserSession, @Param('id') id: string) {
    return this.projectsService.listMembers(session.user.id, id);
  }

  @Post(':id/invitations')
  @ApiOperation({ summary: 'Convidar uma conta existente para o projeto' })
  @ApiResponse({ status: 404, description: 'Conta não encontrada.' })
  @ApiResponse({
    status: 409,
    description: 'O usuário já é membro ou possui convite pendente.',
  })
  inviteMember(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: InviteProjectMemberDto | undefined,
  ) {
    return this.projectsService.inviteMember(session.user.id, id, dto?.email);
  }

  @Delete(':id/members/:memberId')
  @ApiOperation({ summary: 'Remover um membro do projeto' })
  @ApiResponse({
    status: 404,
    description: 'Projeto ou membro não encontrado.',
  })
  removeMember(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('memberId') memberId: string,
  ) {
    return this.projectsService.removeMember(session.user.id, id, memberId);
  }

  @Get(':id/labels')
  @ApiOperation({ summary: 'Listar etiquetas do projeto' })
  findLabels(@Session() session: UserSession, @Param('id') id: string) {
    return this.projectsService.findLabels(session.user.id, id);
  }

  @Post(':id/labels')
  @ApiOperation({ summary: 'Criar etiqueta no projeto' })
  createLabel(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: CreateProjectLabelDto,
  ) {
    return this.projectsService.createLabel(session.user.id, id, dto);
  }

  @Patch(':id/labels/:labelId')
  @ApiOperation({ summary: 'Atualizar etiqueta do projeto' })
  updateLabel(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('labelId') labelId: string,
    @Body() dto: UpdateProjectLabelDto,
  ) {
    return this.projectsService.updateLabel(session.user.id, id, labelId, dto);
  }

  @Delete(':id/labels/:labelId')
  @ApiOperation({ summary: 'Excluir etiqueta do projeto' })
  deleteLabel(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('labelId') labelId: string,
  ) {
    return this.projectsService.deleteLabel(session.user.id, id, labelId);
  }

  @Patch('order')
  @ApiOperation({ summary: 'Salvar a ordem personalizada dos projetos' })
  reorder(@Session() session: UserSession, @Body() dto: ReorderProjectsDto) {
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
  @ApiOperation({
    summary: 'Restaurar projetos excluídos dentro de 10 segundos',
  })
  restoreMany(
    @Session() session: UserSession,
    @Body() dto: RestoreProjectsDto,
  ) {
    return this.projectsService.restoreMany(session.user.id, dto.projects);
  }

  @Post('bulk-delete')
  @ApiOperation({
    summary:
      'Excluir vários projetos com período de restauração de 10 segundos',
  })
  removeMany(@Session() session: UserSession, @Body() dto: BulkProjectIdsDto) {
    return this.projectsService.removeMany(
      session.user.id,
      dto.ids,
      dto.archived,
    );
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar ou arquivar projeto' })
  @ApiResponse({ status: 404, description: 'Projeto não encontrado.' })
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projectsService.update(session.user.id, id, dto);
  }

  @Post(':id/columns')
  @ApiOperation({ summary: 'Adicionar coluna personalizada ao projeto' })
  @ApiResponse({
    status: 403,
    description: 'Limite de colunas do plano atingido.',
  })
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
  @ApiResponse({
    status: 404,
    description: 'Projeto ou coluna não encontrado.',
  })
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

  @Patch(':id/columns/:columnId/archive')
  @ApiOperation({ summary: 'Arquivar ou restaurar coluna personalizada' })
  setColumnArchived(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('columnId') columnId: string,
    @Body() dto: ArchiveProjectColumnDto,
  ) {
    return this.projectsService.setColumnArchived(
      session.user.id,
      id,
      columnId,
      dto.archived,
    );
  }

  @Delete(':id/columns/:columnId')
  @ApiOperation({
    summary:
      'Mover ou arquivar tarefas antes de excluir uma coluna personalizada',
  })
  @ApiResponse({
    status: 404,
    description: 'Projeto ou coluna não encontrado.',
  })
  @ApiResponse({
    status: 409,
    description: 'A coluna ou a quantidade de tarefas mudou.',
  })
  deleteColumn(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('columnId') columnId: string,
    @Body() dto: DeleteProjectColumnDto,
  ) {
    return this.projectsService.deleteColumn(
      session.user.id,
      id,
      columnId,
      dto,
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Excluir projeto' })
  @ApiResponse({ status: 404, description: 'Projeto não encontrado.' })
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.projectsService.remove(session.user.id, id);
  }
}
