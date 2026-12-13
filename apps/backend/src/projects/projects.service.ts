import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { isEmail } from 'class-validator';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  and,
  asc,
  eq,
  isNull,
  isNotNull,
  count,
  inArray,
  max,
  ne,
  or,
  sql,
  lte,
} from 'drizzle-orm';

import { CreateProjectDto } from './dto/create-project.dto.js';
import { ProjectColumnDto } from './dto/project-column.dto.js';
import { DeleteProjectColumnDto } from './dto/delete-project-column.dto.js';
import {
  CreateProjectLabelDto,
  UpdateProjectLabelDto,
} from './dto/project-label.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';
import { attachTaskLabels } from '../tasks/task-labels.js';
import { DATABASE_CONNECTION } from '../database/database-connection.js';
import * as schema from '../database/schema/index.js';
import { RealtimePublisherService } from '../realtime/realtime-publisher.service.js';
import { isProjectColumnIconId } from 'project-column-icons';
import { canCreateCustomColumn, canCreateProject } from './project-limits.js';

@Injectable()
export class ProjectsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ProjectsService.name);
  private readonly deletionTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
    private readonly realtime?: RealtimePublisherService,
  ) {}

  async onModuleInit() {
    const pendingDeletions = await this.db
      .select({
        id: schema.projects.id,
        userId: schema.projects.userId,
        deletedAt: schema.projects.deletedAt,
      })
      .from(schema.projects)
      .where(isNotNull(schema.projects.deletedAt));

    for (const project of pendingDeletions) {
      if (project.deletedAt) {
        this.schedulePermanentDelete(
          project.id,
          project.userId,
          project.deletedAt,
        );
      }
    }
  }

  onModuleDestroy() {
    for (const timer of this.deletionTimers.values()) {
      clearTimeout(timer);
    }
    this.deletionTimers.clear();
  }

  async findAll(userId: string, archived = false) {
    const projects = await this.db.query.projects.findMany({
      where: and(
        isNull(schema.projects.deletedAt),
        archived
          ? isNotNull(schema.projects.archivedAt)
          : isNull(schema.projects.archivedAt),
        or(
          eq(schema.projects.userId, userId),
          inArray(
            schema.projects.id,
            this.db
              .select({ projectId: schema.projectMembers.projectId })
              .from(schema.projectMembers)
              .where(eq(schema.projectMembers.userId, userId)),
          ),
        ),
      ),
      orderBy: (projects, { desc }) => [desc(projects.updatedAt)],
      with: {
        tasks: {
          with: {
            assignees: {
              with: {
                user: { columns: { id: true, name: true, image: true } },
              },
            },
          },
        },
        user: { columns: { plan: true } },
      },
    });

    const tasksWithLabels = await attachTaskLabels(
      this.db,
      projects.flatMap((project) => project.tasks),
    );
    const tasksById = new Map(
      tasksWithLabels.map((task) => {
        const { assignees, ...taskData } = task;
        return [
          task.id,
          {
            ...taskData,
            assignees: assignees.map(({ user }) => user),
          },
        ];
      }),
    );

    return projects.map(({ user: owner, ...project }) => ({
      ...project,
      tasks: project.tasks.map((task) => tasksById.get(task.id)!),
      accessRole:
        project.userId === userId ? ('owner' as const) : ('member' as const),
      ownerPlan: owner.plan,
    }));
  }

  async countActive(userId: string) {
    const [{ value }] = await this.db
      .select({ value: count() })
      .from(schema.projects)
      .where(
        and(
          eq(schema.projects.userId, userId),
          isNull(schema.projects.archivedAt),
          isNull(schema.projects.deletedAt),
        ),
      );

    return { activeProjectCount: value };
  }

  async findColumnOptions() {
    return this.db
      .select()
      .from(schema.projectColumnOptions)
      .where(eq(schema.projectColumnOptions.kind, 'color'))
      .orderBy(
        asc(schema.projectColumnOptions.position),
        asc(schema.projectColumnOptions.id),
      );
  }

  async findOne(userId: string, id: string) {
    const project = await this.db.query.projects.findFirst({
      where: and(
        eq(schema.projects.id, id),
        isNull(schema.projects.deletedAt),
        or(
          eq(schema.projects.userId, userId),
          inArray(
            schema.projects.id,
            this.db
              .select({ projectId: schema.projectMembers.projectId })
              .from(schema.projectMembers)
              .where(eq(schema.projectMembers.userId, userId)),
          ),
        ),
      ),
      with: {
        tasks: {
          with: {
            assignees: {
              with: {
                user: { columns: { id: true, name: true, image: true } },
              },
            },
          },
        },
        user: { columns: { plan: true } },
      },
    });

    if (!project) {
      throw new NotFoundException('Projeto não encontrado');
    }

    const tasksWithLabels = await attachTaskLabels(this.db, project.tasks);
    const tasks = tasksWithLabels.map(({ assignees, ...task }) => ({
      ...task,
      assignees: assignees.map(({ user }) => user),
    }));
    const { user: owner, ...projectData } = project;
    return {
      ...projectData,
      tasks,
      accessRole:
        project.userId === userId ? ('owner' as const) : ('member' as const),
      ownerPlan: owner.plan,
    };
  }

  async findLabels(userId: string, projectId: string) {
    await this.ensureProjectAccess(userId, projectId);

    return this.db
      .select({
        id: schema.projectLabels.id,
        projectId: schema.projectLabels.projectId,
        name: schema.projectLabels.name,
        color: schema.projectLabels.color,
        textColor: schema.projectLabels.textColor,
        createdAt: schema.projectLabels.createdAt,
        updatedAt: schema.projectLabels.updatedAt,
      })
      .from(schema.projectLabels)
      .where(eq(schema.projectLabels.projectId, projectId))
      .orderBy(asc(schema.projectLabels.name));
  }

  async listMembers(userId: string, projectId: string) {
    await this.ensureProjectAccess(userId, projectId);
    const [project] = await this.db
      .select({ id: schema.projects.id, userId: schema.projects.userId })
      .from(schema.projects)
      .where(
        and(
          eq(schema.projects.id, projectId),
          isNull(schema.projects.deletedAt),
        ),
      );
    if (!project) {
      throw new NotFoundException('Projeto não encontrado.');
    }

    const [owner] = await this.db
      .select({
        id: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        image: schema.user.image,
      })
      .from(schema.user)
      .where(eq(schema.user.id, project.userId));
    const members = await this.db
      .select({
        userId: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        image: schema.user.image,
        joinedAt: schema.projectMembers.createdAt,
      })
      .from(schema.projectMembers)
      .innerJoin(schema.user, eq(schema.projectMembers.userId, schema.user.id))
      .where(eq(schema.projectMembers.projectId, projectId))
      .orderBy(asc(schema.user.name));
    const invitations = await this.db
      .select({
        id: schema.projectInvitations.id,
        inviteeUserId: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        status: schema.projectInvitations.status,
        createdAt: schema.projectInvitations.createdAt,
      })
      .from(schema.projectInvitations)
      .innerJoin(
        schema.user,
        eq(schema.projectInvitations.inviteeUserId, schema.user.id),
      )
      .where(
        and(
          eq(schema.projectInvitations.projectId, projectId),
          eq(schema.projectInvitations.status, 'pending'),
        ),
      )
      .orderBy(asc(schema.projectInvitations.createdAt));

    return { owner, members, invitations };
  }

  async inviteMember(userId: string, projectId: string, emailValue: unknown) {
    if (typeof emailValue !== 'string') {
      throw new BadRequestException('Informe um e-mail válido.');
    }
    const email = emailValue.trim().toLowerCase();
    if (!isEmail(email) || email.length > 254) {
      throw new BadRequestException('Informe um e-mail válido.');
    }

    const result = await this.db.transaction(async (tx) => {
      const project = await this.lockOwnedProject(tx, userId, projectId);
      const [invitee] = await tx
        .select({
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
        })
        .from(schema.user)
        .where(
          and(
            eq(sql<string>`lower(${schema.user.email})`, email),
            isNull(schema.user.deletedAt),
          ),
        )
        .limit(1);

      if (!invitee) {
        throw new NotFoundException(
          'Não encontramos uma conta ativa do Propeller com esse e-mail.',
        );
      }
      if (invitee.id === userId) {
        throw new BadRequestException('Você já é proprietário deste projeto.');
      }

      const [member] = await tx
        .select({ userId: schema.projectMembers.userId })
        .from(schema.projectMembers)
        .where(
          and(
            eq(schema.projectMembers.projectId, projectId),
            eq(schema.projectMembers.userId, invitee.id),
          ),
        )
        .for('update');
      if (member) {
        throw new ConflictException('Este usuário já é membro do projeto.');
      }

      const [pendingInvitation] = await tx
        .select({ id: schema.projectInvitations.id })
        .from(schema.projectInvitations)
        .where(
          and(
            eq(schema.projectInvitations.projectId, projectId),
            eq(schema.projectInvitations.inviteeUserId, invitee.id),
            eq(schema.projectInvitations.status, 'pending'),
          ),
        )
        .for('update');
      if (pendingInvitation) {
        throw new ConflictException(
          'Já existe um convite pendente para este usuário.',
        );
      }

      const [owner] = await tx
        .select({ name: schema.user.name })
        .from(schema.user)
        .where(eq(schema.user.id, userId));
      const [invitation] = await tx
        .insert(schema.projectInvitations)
        .values({
          id: crypto.randomUUID(),
          projectId,
          inviterUserId: userId,
          inviteeUserId: invitee.id,
        })
        .returning();

      await tx.insert(schema.notifications).values({
        id: crypto.randomUUID(),
        userId: invitee.id,
        invitationId: invitation.id,
        title: 'Convite para projeto',
        message: `${owner.name} convidou você para o projeto “${project.name}”. Abra a notificação para responder.`,
      });

      return {
        id: invitation.id,
        inviteeUserId: invitee.id,
        name: invitee.name,
        email: invitee.email,
        status: invitation.status,
        createdAt: invitation.createdAt,
      };
    });
    await this.realtime?.publishNotificationChanged(result.inviteeUserId);
    return result;
  }

  async findInvitation(userId: string, invitationId: string) {
    const [invitation] = await this.db
      .select({
        id: schema.projectInvitations.id,
        projectId: schema.projectInvitations.projectId,
        projectName: schema.projects.name,
        ownerName: schema.user.name,
        status: schema.projectInvitations.status,
        createdAt: schema.projectInvitations.createdAt,
        respondedAt: schema.projectInvitations.respondedAt,
      })
      .from(schema.projectInvitations)
      .innerJoin(
        schema.projects,
        eq(schema.projectInvitations.projectId, schema.projects.id),
      )
      .innerJoin(schema.user, eq(schema.projects.userId, schema.user.id))
      .where(
        and(
          eq(schema.projectInvitations.id, invitationId),
          eq(schema.projectInvitations.inviteeUserId, userId),
        ),
      )
      .limit(1);

    if (!invitation) {
      throw new NotFoundException('Convite não encontrado.');
    }
    return invitation;
  }

  async respondInvitation(
    userId: string,
    invitationId: string,
    response: unknown,
  ) {
    if (response !== 'accepted' && response !== 'declined') {
      throw new BadRequestException('Resposta de convite inválida.');
    }

    const updatedInvitation = await this.db.transaction(async (tx) => {
      const [requestedInvitation] = await tx
        .select({ projectId: schema.projectInvitations.projectId })
        .from(schema.projectInvitations)
        .where(
          and(
            eq(schema.projectInvitations.id, invitationId),
            eq(schema.projectInvitations.inviteeUserId, userId),
          ),
        )
        .limit(1);
      if (!requestedInvitation) {
        throw new NotFoundException('Convite não encontrado.');
      }

      const [project] = await tx
        .select({ id: schema.projects.id })
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.id, requestedInvitation.projectId),
            isNull(schema.projects.deletedAt),
          ),
        )
        .for('update');
      if (!project) {
        throw new ConflictException('Este projeto não está mais disponível.');
      }

      const [invitation] = await tx
        .select()
        .from(schema.projectInvitations)
        .where(
          and(
            eq(schema.projectInvitations.id, invitationId),
            eq(schema.projectInvitations.inviteeUserId, userId),
          ),
        )
        .for('update');
      if (!invitation) {
        throw new NotFoundException('Convite não encontrado.');
      }
      if (invitation.status !== 'pending') {
        throw new ConflictException('Este convite já foi respondido.');
      }

      if (response === 'accepted') {
        const [existingMember] = await tx
          .select({ userId: schema.projectMembers.userId })
          .from(schema.projectMembers)
          .where(
            and(
              eq(schema.projectMembers.projectId, invitation.projectId),
              eq(schema.projectMembers.userId, userId),
            ),
          )
          .for('update');
        if (existingMember) {
          throw new ConflictException('Você já é membro deste projeto.');
        }

        await tx.insert(schema.projectMembers).values({
          projectId: invitation.projectId,
          userId,
        });
      }

      const respondedAt = new Date();
      const [updatedInvitation] = await tx
        .update(schema.projectInvitations)
        .set({ status: response, respondedAt, updatedAt: respondedAt })
        .where(
          and(
            eq(schema.projectInvitations.id, invitationId),
            eq(schema.projectInvitations.status, 'pending'),
          ),
        )
        .returning();
      if (!updatedInvitation) {
        throw new ConflictException('Este convite já foi respondido.');
      }

      await tx
        .update(schema.notifications)
        .set({ readAt: respondedAt })
        .where(
          and(
            eq(schema.notifications.invitationId, invitationId),
            eq(schema.notifications.userId, userId),
            isNull(schema.notifications.readAt),
          ),
        );

      return updatedInvitation;
    });
    await this.realtime?.publishNotificationChanged(userId);
    return updatedInvitation;
  }

  async removeMember(userId: string, projectId: string, memberId: string) {
    const result = await this.db.transaction(async (tx) => {
      const project = await this.lockOwnedProject(tx, userId, projectId);
      if (memberId === project.userId) {
        throw new BadRequestException('O proprietário não pode ser removido.');
      }

      const [member] = await tx
        .select({ userId: schema.projectMembers.userId })
        .from(schema.projectMembers)
        .where(
          and(
            eq(schema.projectMembers.projectId, projectId),
            eq(schema.projectMembers.userId, memberId),
          ),
        )
        .for('update');
      if (!member) {
        throw new NotFoundException('Membro não encontrado.');
      }

      await tx
        .delete(schema.projectMembers)
        .where(
          and(
            eq(schema.projectMembers.projectId, projectId),
            eq(schema.projectMembers.userId, memberId),
          ),
        );

      await tx
        .update(schema.calendarReminders)
        .set({ cancelledAt: new Date() })
        .where(
          and(
            eq(schema.calendarReminders.userId, memberId),
            isNull(schema.calendarReminders.cancelledAt),
            inArray(
              schema.calendarReminders.eventId,
              tx
                .select({ id: schema.calendarEvents.id })
                .from(schema.calendarEvents)
                .where(eq(schema.calendarEvents.projectId, projectId)),
            ),
          ),
        );

      await tx
        .delete(schema.taskAssignees)
        .where(
          and(
            eq(schema.taskAssignees.userId, memberId),
            inArray(
              schema.taskAssignees.taskId,
              tx
                .select({ id: schema.tasks.id })
                .from(schema.tasks)
                .where(eq(schema.tasks.projectId, projectId)),
            ),
          ),
        );

      const revokedAt = new Date();
      const revokedInvitations = await tx
        .update(schema.projectInvitations)
        .set({
          status: 'revoked',
          respondedAt: revokedAt,
          updatedAt: revokedAt,
        })
        .where(
          and(
            eq(schema.projectInvitations.projectId, projectId),
            eq(schema.projectInvitations.inviteeUserId, memberId),
            eq(schema.projectInvitations.status, 'pending'),
          ),
        )
        .returning({ id: schema.projectInvitations.id });

      if (revokedInvitations.length > 0) {
        await tx
          .update(schema.notifications)
          .set({ readAt: revokedAt })
          .where(
            and(
              eq(schema.notifications.userId, memberId),
              inArray(
                schema.notifications.invitationId,
                revokedInvitations.map(({ id }) => id),
              ),
            ),
          );
      }

      return { success: true };
    });
    await this.realtime?.publishNotificationChanged(memberId);
    await this.realtime?.publishProjectMembershipChanged(projectId);
    return result;
  }

  async createLabel(
    userId: string,
    projectId: string,
    dto: CreateProjectLabelDto,
  ) {
    const labelData = this.validateProjectLabel(
      dto.name,
      dto.color,
      dto.textColor,
    );

    return this.db.transaction(async (tx) => {
      await this.lockOwnedProject(tx, userId, projectId);

      const [duplicate] = await tx
        .select({ id: schema.projectLabels.id })
        .from(schema.projectLabels)
        .where(
          and(
            eq(schema.projectLabels.projectId, projectId),
            eq(schema.projectLabels.normalizedName, labelData.normalizedName),
          ),
        );
      if (duplicate) {
        throw new ConflictException(
          'Já existe uma etiqueta com esse nome neste projeto.',
        );
      }

      const [label] = await tx
        .insert(schema.projectLabels)
        .values({
          id: crypto.randomUUID(),
          projectId,
          ...labelData,
        })
        .returning();

      return label;
    });
  }

  async updateLabel(
    userId: string,
    projectId: string,
    labelId: string,
    dto: UpdateProjectLabelDto,
  ) {
    if (
      dto.name === undefined &&
      dto.color === undefined &&
      dto.textColor === undefined
    ) {
      throw new BadRequestException(
        'Informe o nome ou uma das cores da etiqueta.',
      );
    }

    return this.db.transaction(async (tx) => {
      await this.lockOwnedProject(tx, userId, projectId);

      const [existingLabel] = await tx
        .select()
        .from(schema.projectLabels)
        .where(
          and(
            eq(schema.projectLabels.id, labelId),
            eq(schema.projectLabels.projectId, projectId),
          ),
        )
        .for('update');
      if (!existingLabel) {
        throw new NotFoundException('Etiqueta não encontrada.');
      }

      const labelData = this.validateProjectLabel(
        dto.name ?? existingLabel.name,
        dto.color ?? existingLabel.color,
        dto.textColor === undefined ? existingLabel.textColor : dto.textColor,
      );
      const [duplicate] = await tx
        .select({ id: schema.projectLabels.id })
        .from(schema.projectLabels)
        .where(
          and(
            eq(schema.projectLabels.projectId, projectId),
            eq(schema.projectLabels.normalizedName, labelData.normalizedName),
            ne(schema.projectLabels.id, labelId),
          ),
        );
      if (duplicate) {
        throw new ConflictException(
          'Já existe uma etiqueta com esse nome neste projeto.',
        );
      }

      const [label] = await tx
        .update(schema.projectLabels)
        .set({ ...labelData, updatedAt: new Date() })
        .where(eq(schema.projectLabels.id, labelId))
        .returning();

      return label;
    });
  }

  async deleteLabel(userId: string, projectId: string, labelId: string) {
    return this.db.transaction(async (tx) => {
      await this.lockOwnedProject(tx, userId, projectId);

      const [label] = await tx
        .delete(schema.projectLabels)
        .where(
          and(
            eq(schema.projectLabels.id, labelId),
            eq(schema.projectLabels.projectId, projectId),
          ),
        )
        .returning({ id: schema.projectLabels.id });
      if (!label) {
        throw new NotFoundException('Etiqueta não encontrada.');
      }

      return { success: true };
    });
  }

  async create(userId: string, dto: CreateProjectDto) {
    return this.db.transaction(async (tx) => {
      const [account] = await tx
        .select({ plan: schema.user.plan })
        .from(schema.user)
        .where(eq(schema.user.id, userId))
        .for('update');

      if (!account) {
        throw new NotFoundException('Conta não encontrada.');
      }

      if (account.plan !== 'premium') {
        const [{ value: projectCount }] = await tx
          .select({ value: count() })
          .from(schema.projects)
          .where(
            and(
              eq(schema.projects.userId, userId),
              isNull(schema.projects.archivedAt),
              isNull(schema.projects.deletedAt),
            ),
          );
        if (!canCreateProject(account.plan, projectCount)) {
          throw new ForbiddenException(
            'O plano Free permite até 2 projetos ativos. Arquive um projeto para liberar uma vaga.',
          );
        }
      }

      const [lastProject] = await tx
        .select({ position: max(schema.projects.position) })
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.userId, userId),
            isNull(schema.projects.archivedAt),
            isNull(schema.projects.deletedAt),
          ),
        );

      const activeColors = await tx
        .select()
        .from(schema.projectColumnOptions)
        .where(
          and(
            eq(schema.projectColumnOptions.kind, 'color'),
            eq(schema.projectColumnOptions.enabled, true),
          ),
        )
        .for('share');
      const resolveDefaultColor = (preferredId: string | undefined) =>
        activeColors.find((option) => option.id === preferredId) ??
        activeColors[0];
      const columns = schema.DEFAULT_PROJECT_COLUMNS.map((column) => {
        const colorOption = resolveDefaultColor(column.colorOptionId);
        if (!colorOption) {
          throw new ConflictException(
            'Não há opções ativas de ícone e cor para criar o projeto.',
          );
        }
        return {
          ...column,
          colorOptionId: colorOption.id,
        };
      });

      const [project] = await tx
        .insert(schema.projects)
        .values({
          id: crypto.randomUUID(),
          userId,
          name: dto.name,
          description: dto.description,
          position: (lastProject?.position ?? -1) + 1,
          columns,
        })
        .returning();

      return {
        ...project,
        accessRole: 'owner' as const,
        ownerPlan: account.plan,
      };
    });
  }

  async reorder(userId: string, ids: string[], archived: boolean) {
    if (ids.length === 0) {
      throw new BadRequestException(
        'A lista de projetos não pode ficar vazia.',
      );
    }

    const requestedIds = new Set(ids);
    if (requestedIds.size !== ids.length) {
      throw new BadRequestException(
        'A lista de projetos contém IDs duplicados.',
      );
    }

    await this.db.transaction(async (tx) => {
      await tx
        .select({ id: schema.user.id })
        .from(schema.user)
        .where(eq(schema.user.id, userId))
        .for('update');

      const projectFilter = and(
        eq(schema.projects.userId, userId),
        isNull(schema.projects.deletedAt),
        archived
          ? isNotNull(schema.projects.archivedAt)
          : isNull(schema.projects.archivedAt),
      );
      const existingProjects = await tx
        .select({ id: schema.projects.id })
        .from(schema.projects)
        .where(projectFilter)
        .for('update');
      const existingIds = new Set(
        existingProjects.map((project) => project.id),
      );

      if (
        ids.length !== existingIds.size ||
        ids.some((id) => !existingIds.has(id))
      ) {
        throw new BadRequestException(
          'A ordem deve incluir todos os projetos da lista atual e somente esses projetos.',
        );
      }

      const positions = ids.map(
        (id, position) => sql`WHEN ${id} THEN ${position}`,
      );
      await tx
        .update(schema.projects)
        .set({
          position: sql<number>`CASE ${schema.projects.id} ${sql.join(positions, sql` `)} END`,
        })
        .where(and(projectFilter, inArray(schema.projects.id, ids)));
    });

    return { success: true };
  }

  async update(userId: string, id: string, dto: UpdateProjectDto) {
    if (dto.archivedAt === null) {
      return this.db.transaction(async (tx) => {
        const [account] = await tx
          .select({ plan: schema.user.plan })
          .from(schema.user)
          .where(eq(schema.user.id, userId))
          .for('update');
        if (!account) throw new NotFoundException('Conta não encontrada.');

        const [existingProject] = await tx
          .select({ archivedAt: schema.projects.archivedAt })
          .from(schema.projects)
          .where(
            and(
              eq(schema.projects.id, id),
              eq(schema.projects.userId, userId),
              isNull(schema.projects.deletedAt),
            ),
          )
          .for('update');
        if (!existingProject) {
          throw new NotFoundException('Projeto não encontrado');
        }

        if (existingProject.archivedAt) {
          const [{ value: activeCount }] = await tx
            .select({ value: count() })
            .from(schema.projects)
            .where(
              and(
                eq(schema.projects.userId, userId),
                isNull(schema.projects.archivedAt),
                isNull(schema.projects.deletedAt),
              ),
            );
          if (!canCreateProject(account.plan, activeCount)) {
            throw new ForbiddenException(
              'O plano Free permite até 2 projetos ativos. Arquive um projeto para liberar uma vaga.',
            );
          }
        }

        const [lastProject] = await tx
          .select({ position: max(schema.projects.position) })
          .from(schema.projects)
          .where(
            and(
              eq(schema.projects.userId, userId),
              isNull(schema.projects.archivedAt),
              isNull(schema.projects.deletedAt),
              ne(schema.projects.id, id),
            ),
          );
        const [project] = await tx
          .update(schema.projects)
          .set({
            ...dto,
            archivedAt: null,
            position: (lastProject?.position ?? -1) + 1,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(schema.projects.id, id),
              eq(schema.projects.userId, userId),
              isNull(schema.projects.deletedAt),
            ),
          )
          .returning();

        if (!project) {
          throw new NotFoundException('Projeto não encontrado');
        }

        return project;
      });
    }

    const [project] = await this.db
      .update(schema.projects)
      .set({
        ...dto,
        archivedAt:
          dto.archivedAt === null
            ? null
            : dto.archivedAt
              ? new Date(dto.archivedAt)
              : undefined,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.projects.id, id),
          eq(schema.projects.userId, userId),
          isNull(schema.projects.deletedAt),
        ),
      )
      .returning();

    if (!project) {
      throw new NotFoundException('Projeto não encontrado');
    }

    return project;
  }

  async createColumn(userId: string, projectId: string, dto: ProjectColumnDto) {
    const name = typeof dto?.name === 'string' ? dto.name.trim() : '';
    if (!name || name.length > 40) {
      throw new BadRequestException(
        'Informe um nome de coluna de até 40 caracteres.',
      );
    }

    return this.db.transaction(async (tx) => {
      const [account] = await tx
        .select({ plan: schema.user.plan })
        .from(schema.user)
        .where(eq(schema.user.id, userId))
        .for('update');

      if (!account) {
        throw new NotFoundException('Conta não encontrada.');
      }

      const [project] = await tx
        .select({ id: schema.projects.id, columns: schema.projects.columns })
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.id, projectId),
            eq(schema.projects.userId, userId),
            isNull(schema.projects.deletedAt),
          ),
        )
        .for('update');

      if (!project) {
        throw new NotFoundException('Projeto não encontrado.');
      }

      const customColumnCount = project.columns.filter(
        (column) => column.isCustom,
      ).length;
      if (!canCreateCustomColumn(account.plan, customColumnCount)) {
        throw new ForbiddenException(
          'O plano Free permite adicionar uma coluna personalizada por projeto.',
        );
      }

      const activeColors = await tx
        .select()
        .from(schema.projectColumnOptions)
        .where(
          and(
            eq(schema.projectColumnOptions.kind, 'color'),
            eq(schema.projectColumnOptions.enabled, true),
          ),
        )
        .for('share');
      const resolveColor = (requestedId?: string) => {
        const option = activeColors.find((item) => item.id === requestedId);
        if (!option) {
          throw new BadRequestException(
            requestedId
              ? 'A opção selecionada não está disponível.'
              : 'Não há opções de coluna disponíveis para este tipo.',
          );
        }
        return option.id;
      };

      if (
        dto.iconOptionId != null &&
        !isProjectColumnIconId(dto.iconOptionId)
      ) {
        throw new BadRequestException('O Ã­cone selecionado nÃ£o Ã© vÃ¡lido.');
      }

      const column = {
        id: crypto.randomUUID(),
        name,
        position: project.columns.length,
        isCustom: true,
        ...(dto.iconOptionId === null
          ? {}
          : { iconOptionId: dto.iconOptionId ?? 'icon-circle' }),
        colorOptionId: resolveColor(dto.colorOptionId),
      };
      await tx
        .update(schema.projects)
        .set({
          columns: [...project.columns, column],
          updatedAt: new Date(),
        })
        .where(eq(schema.projects.id, projectId));

      return column;
    });
  }

  async renameColumn(
    userId: string,
    projectId: string,
    columnId: string,
    dto: ProjectColumnDto,
  ) {
    const name = typeof dto?.name === 'string' ? dto.name.trim() : '';
    if (!name || name.length > 40) {
      throw new BadRequestException(
        'Informe um nome de coluna de até 40 caracteres.',
      );
    }

    return this.db.transaction(async (tx) => {
      const [project] = await tx
        .select({ id: schema.projects.id, columns: schema.projects.columns })
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.id, projectId),
            eq(schema.projects.userId, userId),
            isNull(schema.projects.deletedAt),
          ),
        )
        .for('update');

      if (!project) {
        throw new NotFoundException('Projeto não encontrado.');
      }

      const column = project.columns.find((item) => item.id === columnId);
      if (!column) {
        throw new NotFoundException('Coluna não encontrada.');
      }

      const activeColors =
        dto.colorOptionId !== undefined || !column.colorOptionId
          ? await tx
              .select()
              .from(schema.projectColumnOptions)
              .where(
                and(
                  eq(schema.projectColumnOptions.kind, 'color'),
                  eq(schema.projectColumnOptions.enabled, true),
                ),
              )
              .for('share')
          : [];
      const resolveOption = (
        kind: 'icon' | 'color',
        requestedId: string | undefined,
        currentId: string | undefined,
      ) => {
        if (requestedId !== undefined) {
          if (requestedId === currentId && currentId) return currentId;
          const option = activeColors.find(
            (item) => item.kind === kind && item.id === requestedId,
          );
          if (!option) {
            throw new BadRequestException(
              'A opção selecionada não está disponível.',
            );
          }
          return option.id;
        }
        if (currentId) return currentId;
        const option = activeColors.find((item) => item.kind === kind);
        if (!option) {
          throw new BadRequestException(
            'Não há opções de coluna disponíveis para este tipo.',
          );
        }
        return option.id;
      };
      let iconOptionId = column.iconOptionId;
      if (dto.iconOptionId === null) {
        iconOptionId = undefined;
      } else if (dto.iconOptionId !== undefined) {
        if (!isProjectColumnIconId(dto.iconOptionId)) {
          throw new BadRequestException('Invalid column icon.');
        }
        iconOptionId = dto.iconOptionId;
      }
      const renamedColumn = {
        ...column,
        name,
        iconOptionId,
        colorOptionId: resolveOption(
          'color',
          dto.colorOptionId,
          column.colorOptionId,
        ),
      };
      await tx
        .update(schema.projects)
        .set({
          columns: project.columns.map((item) =>
            item.id === columnId ? renamedColumn : item,
          ),
          updatedAt: new Date(),
        })
        .where(eq(schema.projects.id, projectId));

      return renamedColumn;
    });
  }

  async deleteColumn(
    userId: string,
    projectId: string,
    columnId: string,
    dto: DeleteProjectColumnDto = {},
  ) {
    try {
      return await this.db.transaction(
        async (tx) => {
          const [project] = await tx
            .select({
              id: schema.projects.id,
              columns: schema.projects.columns,
            })
            .from(schema.projects)
            .where(
              and(
                eq(schema.projects.id, projectId),
                eq(schema.projects.userId, userId),
                isNull(schema.projects.deletedAt),
              ),
            )
            .for('update');
          if (!project) throw new NotFoundException('Projeto não encontrado.');

          const column = project.columns.find((item) => item.id === columnId);
          if (!column || !column.isCustom) {
            throw new NotFoundException('Coluna personalizada não encontrada.');
          }
          const activeColumns = project.columns.filter(
            (item) => !item.archivedAt,
          );
          if (!column.archivedAt && activeColumns.length <= 1) {
            throw new ConflictException(
              'O projeto precisa manter ao menos uma coluna ativa.',
            );
          }

          const sourceTasks = await tx
            .select({ id: schema.tasks.id, position: schema.tasks.position })
            .from(schema.tasks)
            .where(
              and(
                eq(schema.tasks.projectId, projectId),
                eq(schema.tasks.status, columnId),
                isNull(schema.tasks.archivedAt),
              ),
            )
            .orderBy(
              asc(schema.tasks.position),
              asc(schema.tasks.createdAt),
              asc(schema.tasks.id),
            )
            .for('update');

          if (
            dto.expectedTaskCount !== undefined &&
            dto.expectedTaskCount !== sourceTasks.length
          ) {
            throw new ConflictException(
              'A quantidade de tarefas mudou. Atualize o quadro e tente novamente.',
            );
          }
          if (sourceTasks.length > 0 && !dto.strategy) {
            throw new ConflictException(
              'Escolha mover ou arquivar as tarefas antes de excluir esta coluna.',
            );
          }
          if (dto.strategy && dto.expectedTaskCount === undefined) {
            throw new BadRequestException(
              'A quantidade de tarefas esperada é obrigatória.',
            );
          }

          const taskChanges: {
            id: string;
            status: string;
            position: number;
            archivedAt: Date | null;
            updatedAt: Date;
          }[] = [];
          const now = new Date();

          if (dto.strategy === 'move') {
            const targetColumn = project.columns.find(
              (item) => item.id === dto.targetColumnId && !item.archivedAt,
            );
            if (!targetColumn || targetColumn.id === columnId) {
              throw new BadRequestException(
                'Selecione outra coluna ativa deste projeto como destino.',
              );
            }
            const destinationTasks = await tx
              .select({ position: schema.tasks.position })
              .from(schema.tasks)
              .where(
                and(
                  eq(schema.tasks.projectId, projectId),
                  eq(schema.tasks.status, targetColumn.id),
                  isNull(schema.tasks.archivedAt),
                ),
              )
              .orderBy(asc(schema.tasks.position))
              .for('update');
            const firstPosition =
              Math.max(
                -1,
                ...destinationTasks.map(({ position }) => position),
              ) + 1;

            for (const [index, task] of sourceTasks.entries()) {
              const position = firstPosition + index;
              await tx
                .update(schema.tasks)
                .set({ status: targetColumn.id, position, updatedAt: now })
                .where(eq(schema.tasks.id, task.id));
              taskChanges.push({
                id: task.id,
                status: targetColumn.id,
                position,
                archivedAt: null,
                updatedAt: now,
              });
            }
          } else if (dto.strategy === 'archive' && sourceTasks.length) {
            const archivedTasks = await tx
              .update(schema.tasks)
              .set({ archivedAt: now, updatedAt: now })
              .where(
                inArray(
                  schema.tasks.id,
                  sourceTasks.map(({ id }) => id),
                ),
              )
              .returning({
                id: schema.tasks.id,
                status: schema.tasks.status,
                position: schema.tasks.position,
                archivedAt: schema.tasks.archivedAt,
                updatedAt: schema.tasks.updatedAt,
              });
            taskChanges.push(...archivedTasks);
          }

          const columns = project.columns
            .filter((item) => item.id !== columnId)
            .map((item, position) => ({ ...item, position }));
          await tx
            .update(schema.projects)
            .set({ columns, updatedAt: now })
            .where(eq(schema.projects.id, projectId));

          return {
            columns,
            affectedTaskCount: sourceTasks.length,
            taskChanges,
          };
        },
        { isolationLevel: 'serializable' },
      );
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? (error as { code?: unknown }).code
          : undefined;
      if (code === '40001' || code === '40P01') {
        throw new ConflictException(
          'O projeto mudou durante a operação. Atualize o quadro e tente novamente.',
        );
      }
      throw error;
    }
  }
  async reorderColumns(userId: string, projectId: string, ids: string[]) {
    return this.db.transaction(async (tx) => {
      const [project] = await tx
        .select({ id: schema.projects.id, columns: schema.projects.columns })
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.id, projectId),
            eq(schema.projects.userId, userId),
            isNull(schema.projects.deletedAt),
          ),
        )
        .for('update');

      if (!project) {
        throw new NotFoundException('Projeto não encontrado.');
      }

      const requestedIds = new Set(ids);
      if (
        requestedIds.size !== ids.length ||
        ids.length !== project.columns.length ||
        project.columns.some((column) => !requestedIds.has(column.id))
      ) {
        throw new BadRequestException('A ordem das colunas é inválida.');
      }

      const columnsById = new Map(
        project.columns.map((column) => [column.id, column]),
      );
      const columns = ids.map((id, position) => {
        const column = columnsById.get(id);
        if (!column) {
          throw new BadRequestException('A ordem das colunas é inválida.');
        }

        return { ...column, position };
      });

      await tx
        .update(schema.projects)
        .set({ columns, updatedAt: new Date() })
        .where(eq(schema.projects.id, projectId));

      return columns;
    });
  }

  async setColumnArchived(
    userId: string,
    projectId: string,
    columnId: string,
    archived: unknown,
  ): Promise<schema.ProjectColumn> {
    if (typeof archived !== 'boolean') {
      throw new BadRequestException('O estado de arquivamento é inválido.');
    }

    return this.db.transaction(async (tx) => {
      const [project] = await tx
        .select({ id: schema.projects.id, columns: schema.projects.columns })
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.id, projectId),
            eq(schema.projects.userId, userId),
            isNull(schema.projects.deletedAt),
          ),
        )
        .for('update');

      if (!project) {
        throw new NotFoundException('Projeto não encontrado.');
      }

      const target = project.columns.find((column) => column.id === columnId);
      if (!target || !target.isCustom) {
        throw new NotFoundException('Coluna personalizada não encontrada.');
      }

      const updatedColumn = {
        ...target,
        archivedAt: archived ? new Date().toISOString() : null,
      };
      const columns = project.columns.map((column) =>
        column.id === columnId ? updatedColumn : column,
      );

      await tx
        .update(schema.projects)
        .set({ columns, updatedAt: new Date() })
        .where(eq(schema.projects.id, projectId));

      return updatedColumn;
    });
  }

  async remove(userId: string, id: string) {
    const [project] = await this.softDeleteMany(userId, [id]);
    return project;
  }

  async removeMany(userId: string, ids: string[], archived?: boolean) {
    return this.softDeleteMany(userId, ids, archived);
  }

  async restoreMany(
    userId: string,
    entries: { id: string; deletedAt: string }[],
  ) {
    if (entries.length === 0) {
      throw new BadRequestException(
        'Selecione ao menos um projeto para restaurar.',
      );
    }
    const ids = entries.map((entry) => entry.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException(
        'A lista de projetos contém IDs duplicados.',
      );
    }
    const expectedDeletionTimes = new Map(
      entries.map((entry) => [entry.id, new Date(entry.deletedAt).getTime()]),
    );
    if (
      [...expectedDeletionTimes.values()].some((time) => !Number.isFinite(time))
    ) {
      throw new BadRequestException(
        'O prazo de restauração informado é inválido.',
      );
    }

    await this.db.transaction(async (tx) => {
      const [account] = await tx
        .select({ plan: schema.user.plan })
        .from(schema.user)
        .where(eq(schema.user.id, userId))
        .for('update');
      if (!account) throw new NotFoundException('Conta não encontrada.');

      const projects = await tx
        .select({
          id: schema.projects.id,
          deletedAt: schema.projects.deletedAt,
          archivedAt: schema.projects.archivedAt,
        })
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.userId, userId),
            inArray(schema.projects.id, ids),
            isNotNull(schema.projects.deletedAt),
          ),
        )
        .for('update');

      const now = Date.now();
      const restoreWindow = 10_000;
      if (
        projects.length !== ids.length ||
        projects.some((project) => {
          const expected = expectedDeletionTimes.get(project.id);
          const actual = project.deletedAt?.getTime();
          return (
            expected === undefined ||
            actual !== expected ||
            actual <= now - restoreWindow
          );
        })
      ) {
        throw new BadRequestException(
          'O prazo para restaurar um ou mais projetos expirou.',
        );
      }

      const activeRestorations = projects.filter(
        (project) => !project.archivedAt,
      );
      if (activeRestorations.length > 0) {
        const [{ value: activeCount }] = await tx
          .select({ value: count() })
          .from(schema.projects)
          .where(
            and(
              eq(schema.projects.userId, userId),
              isNull(schema.projects.archivedAt),
              isNull(schema.projects.deletedAt),
            ),
          );
        for (let index = 0; index < activeRestorations.length; index += 1) {
          if (!canCreateProject(account.plan, activeCount + index)) {
            throw new ForbiddenException(
              'O plano Free permite até 2 projetos ativos. Arquive um projeto para restaurar este.',
            );
          }
        }
      }

      await tx
        .update(schema.projects)
        .set({ deletedAt: null, updatedAt: new Date() })
        .where(
          and(
            eq(schema.projects.userId, userId),
            inArray(schema.projects.id, ids),
            isNotNull(schema.projects.deletedAt),
          ),
        );
    });

    for (const id of ids) {
      const timer = this.deletionTimers.get(id);
      if (timer) clearTimeout(timer);
      this.deletionTimers.delete(id);
    }
    return { success: true };
  }

  async archiveMany(
    userId: string,
    ids: string[],
    sourceArchived: boolean | undefined,
    archived: boolean,
  ) {
    if (ids.length === 0) {
      throw new BadRequestException('Selecione ao menos um projeto.');
    }
    if (sourceArchived !== undefined && sourceArchived === archived) {
      throw new BadRequestException(
        'A ação de arquivamento não é válida para a lista selecionada.',
      );
    }
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException(
        'A lista de projetos contém IDs duplicados.',
      );
    }

    await this.db.transaction(async (tx) => {
      const [account] = await tx
        .select({ plan: schema.user.plan })
        .from(schema.user)
        .where(eq(schema.user.id, userId))
        .for('update');
      if (!account) throw new NotFoundException('Conta não encontrada.');

      const projects = await tx
        .select({
          id: schema.projects.id,
          archivedAt: schema.projects.archivedAt,
        })
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.userId, userId),
            inArray(schema.projects.id, ids),
            isNull(schema.projects.deletedAt),
          ),
        )
        .for('update');
      if (projects.length !== ids.length) {
        throw new BadRequestException(
          'Um ou mais projetos não pertencem a esta lista.',
        );
      }
      if (
        sourceArchived !== undefined &&
        projects.some(
          (project) => sourceArchived !== (project.archivedAt !== null),
        )
      ) {
        throw new BadRequestException(
          'Um ou mais projetos não correspondem à aba selecionada.',
        );
      }

      const updates: {
        id: string;
        position: number;
      }[] = [];
      if (!archived) {
        const [{ value: activeCount }] = await tx
          .select({ value: count() })
          .from(schema.projects)
          .where(
            and(
              eq(schema.projects.userId, userId),
              isNull(schema.projects.archivedAt),
              isNull(schema.projects.deletedAt),
            ),
          );
        for (let index = 0; index < ids.length; index += 1) {
          if (!canCreateProject(account.plan, activeCount + index)) {
            throw new ForbiddenException(
              'O plano Free permite até 2 projetos ativos. Arquive um projeto para liberar uma vaga.',
            );
          }
        }

        const [lastProject] = await tx
          .select({ position: max(schema.projects.position) })
          .from(schema.projects)
          .where(
            and(
              eq(schema.projects.userId, userId),
              isNull(schema.projects.archivedAt),
              isNull(schema.projects.deletedAt),
            ),
          );
        const firstPosition = (lastProject?.position ?? -1) + 1;
        ids.forEach((id, index) =>
          updates.push({ id, position: firstPosition + index }),
        );
      }

      const updateValues = archived
        ? { archivedAt: new Date(), updatedAt: new Date() }
        : {
            archivedAt: null,
            updatedAt: new Date(),
            position: sql<number>`CASE ${schema.projects.id} ${sql.join(
              updates.map(
                ({ id, position }) => sql`WHEN ${id} THEN ${position}`,
              ),
              sql` `,
            )} END`,
          };
      await tx
        .update(schema.projects)
        .set(updateValues)
        .where(
          and(
            eq(schema.projects.userId, userId),
            inArray(schema.projects.id, ids),
            isNull(schema.projects.deletedAt),
          ),
        );
    });

    return { success: true };
  }

  private async softDeleteMany(
    userId: string,
    ids: string[],
    sourceArchived?: boolean,
  ) {
    if (ids.length === 0) {
      throw new BadRequestException(
        'Selecione ao menos um projeto para excluir.',
      );
    }
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException(
        'A lista de projetos contém IDs duplicados.',
      );
    }

    const deletedProjects = await this.db.transaction(async (tx) => {
      const projects = await tx
        .select({
          id: schema.projects.id,
          archivedAt: schema.projects.archivedAt,
        })
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.userId, userId),
            inArray(schema.projects.id, ids),
            isNull(schema.projects.deletedAt),
          ),
        )
        .for('update');
      if (projects.length !== ids.length) {
        throw new NotFoundException(
          'Um ou mais projetos não foram encontrados.',
        );
      }
      if (
        sourceArchived !== undefined &&
        projects.some(
          (project) => sourceArchived !== (project.archivedAt !== null),
        )
      ) {
        throw new BadRequestException(
          'Um ou mais projetos não correspondem à aba selecionada.',
        );
      }

      const deletedAt = new Date();
      return tx
        .update(schema.projects)
        .set({ deletedAt, updatedAt: deletedAt })
        .where(
          and(
            eq(schema.projects.userId, userId),
            inArray(schema.projects.id, ids),
            isNull(schema.projects.deletedAt),
          ),
        )
        .returning({
          id: schema.projects.id,
          deletedAt: schema.projects.deletedAt,
        });
    });

    for (const project of deletedProjects) {
      if (project.deletedAt) {
        this.schedulePermanentDelete(project.id, userId, project.deletedAt);
      }
    }
    return deletedProjects;
  }

  private schedulePermanentDelete(id: string, userId: string, deletedAt: Date) {
    const currentTimer = this.deletionTimers.get(id);
    if (currentTimer) clearTimeout(currentTimer);

    const delay = Math.max(0, deletedAt.getTime() + 10_000 - Date.now());
    const timer = setTimeout(() => {
      this.deletionTimers.delete(id);
      void this.permanentlyDeleteExpired(id, userId).catch((error: unknown) => {
        this.logger.error(
          `Could not permanently delete project ${id}: ${
            error instanceof Error ? error.message : String(error)
          }`,
          error instanceof Error ? error.stack : undefined,
        );
        this.schedulePermanentDelete(id, userId, new Date(Date.now() - 5_000));
      });
    }, delay);
    timer.unref?.();
    this.deletionTimers.set(id, timer);
  }

  private async permanentlyDeleteExpired(id: string, userId: string) {
    await this.db
      .delete(schema.projects)
      .where(
        and(
          eq(schema.projects.id, id),
          eq(schema.projects.userId, userId),
          isNotNull(schema.projects.deletedAt),
          lte(schema.projects.deletedAt, new Date(Date.now() - 10_000)),
        ),
      );
  }

  private validateProjectLabel(
    nameValue: unknown,
    colorValue: unknown,
    textColorValue?: unknown,
  ) {
    if (typeof nameValue !== 'string') {
      throw new BadRequestException('O nome da etiqueta é obrigatório.');
    }

    const name = nameValue.normalize('NFKC').trim().replace(/\s+/gu, ' ');
    if (!name) {
      throw new BadRequestException('O nome da etiqueta é obrigatório.');
    }
    if (name.length > 40) {
      throw new BadRequestException(
        'O nome da etiqueta deve ter no máximo 40 caracteres.',
      );
    }
    if (typeof colorValue !== 'string' || !/^#[0-9a-f]{6}$/i.test(colorValue)) {
      throw new BadRequestException(
        'A cor da etiqueta deve estar no formato hexadecimal #RRGGBB.',
      );
    }
    if (
      textColorValue !== undefined &&
      textColorValue !== null &&
      (typeof textColorValue !== 'string' ||
        !/^#[0-9a-f]{6}$/i.test(textColorValue))
    ) {
      throw new BadRequestException(
        'A cor do texto deve estar no formato hexadecimal #RRGGBB.',
      );
    }

    return {
      name,
      normalizedName: name.toLowerCase(),
      color: colorValue.toUpperCase(),
      textColor: textColorValue?.toUpperCase() ?? null,
    };
  }

  private async ensureProjectAccess(userId: string, projectId: string) {
    const [project] = await this.db
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .where(
        and(
          eq(schema.projects.id, projectId),
          isNull(schema.projects.deletedAt),
          or(
            eq(schema.projects.userId, userId),
            inArray(
              schema.projects.id,
              this.db
                .select({ projectId: schema.projectMembers.projectId })
                .from(schema.projectMembers)
                .where(eq(schema.projectMembers.userId, userId)),
            ),
          ),
        ),
      );
    if (!project) {
      throw new NotFoundException('Projeto não encontrado.');
    }
  }

  private async lockOwnedProject(
    tx: Parameters<Parameters<typeof this.db.transaction>[0]>[0],
    userId: string,
    projectId: string,
  ) {
    const [project] = await tx
      .select({
        id: schema.projects.id,
        name: schema.projects.name,
        userId: schema.projects.userId,
      })
      .from(schema.projects)
      .where(
        and(
          eq(schema.projects.id, projectId),
          eq(schema.projects.userId, userId),
          isNull(schema.projects.deletedAt),
        ),
      )
      .for('update');
    if (!project) {
      throw new NotFoundException('Projeto não encontrado.');
    }
    return project;
  }
}
