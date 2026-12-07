import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { UpdateTaskDto } from './dto/update-task.dto.js';
import { CreateTaskDto } from './dto/create-task.dto.js';
import { DATABASE_CONNECTION } from '../database/database-connection.js';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../database/schema/index.js';
import type { TaskActivityChange } from '../database/schema/tasks.js';
import { attachTaskLabels } from './task-labels.js';

@Injectable()
export class TasksService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async findAll(userId: string, projectId: string) {
    await this.ensureProjectAccess(userId, projectId);

    const tasks = await this.db.query.tasks.findMany({
      where: eq(schema.tasks.projectId, projectId),
      orderBy: (tasks, { asc }) => [asc(tasks.status), asc(tasks.position)],
      with: {
        assignees: {
          with: { user: { columns: { id: true, name: true, image: true } } },
        },
      },
    });

    return (await attachTaskLabels(this.db, tasks)).map(
      ({ assignees, ...task }) => ({
        ...task,
        assignees: assignees.map(({ user: assignedUser }) => assignedUser),
      }),
    );
  }

  async findOne(userId: string, projectId: string, id: string) {
    await this.ensureProjectAccess(userId, projectId);

    const task = await this.db.query.tasks.findFirst({
      where: and(
        eq(schema.tasks.id, id),
        eq(schema.tasks.projectId, projectId),
      ),
      with: {
        assignees: {
          with: { user: { columns: { id: true, name: true, image: true } } },
        },
      },
    });

    if (!task) {
      throw new NotFoundException('Tarefa não encontrada');
    }

    const { assignees, ...taskData } = task;
    return {
      ...taskData,
      labels: await this.findTaskLabels(task.id),
      assignees: assignees.map(({ user: assignedUser }) => assignedUser),
    };
  }

  async findComments(userId: string, projectId: string, taskId: string) {
    await this.ensureTaskOwnership(userId, projectId, taskId);
    return this.db.query.taskComments.findMany({
      where: eq(schema.taskComments.taskId, taskId),
      orderBy: (comments, { asc }) => [asc(comments.createdAt)],
      with: { author: { columns: { id: true, name: true, image: true } } },
    });
  }

  async findActivities(userId: string, projectId: string, taskId: string) {
    await this.ensureTaskOwnership(userId, projectId, taskId);
    return this.db.query.taskActivities.findMany({
      where: eq(schema.taskActivities.taskId, taskId),
      orderBy: (activities, { asc }) => [asc(activities.createdAt)],
      with: { author: { columns: { id: true, name: true, image: true } } },
    });
  }

  async findLabels(userId: string, projectId: string, taskId: string) {
    await this.ensureTaskOwnership(userId, projectId, taskId);
    return this.findTaskLabels(taskId);
  }

  async addLabel(
    userId: string,
    projectId: string,
    taskId: string,
    labelId: string,
  ) {
    await this.ensureTaskOwnership(userId, projectId, taskId);

    await this.db.transaction(async (tx) => {
      const [task] = await tx
        .select({ id: schema.tasks.id })
        .from(schema.tasks)
        .where(
          and(
            eq(schema.tasks.id, taskId),
            eq(schema.tasks.projectId, projectId),
          ),
        )
        .for('update');
      if (!task) {
        throw new NotFoundException('Tarefa não encontrada.');
      }

      const [label] = await tx
        .select({ id: schema.projectLabels.id })
        .from(schema.projectLabels)
        .where(
          and(
            eq(schema.projectLabels.id, labelId),
            eq(schema.projectLabels.projectId, projectId),
          ),
        )
        .for('update');
      if (!label) {
        throw new NotFoundException('Etiqueta não encontrada neste projeto.');
      }

      await tx
        .insert(schema.taskLabels)
        .values({ taskId, labelId })
        .onConflictDoNothing();
    });

    return this.findTaskLabels(taskId);
  }

  async removeLabel(
    userId: string,
    projectId: string,
    taskId: string,
    labelId: string,
  ) {
    await this.ensureTaskOwnership(userId, projectId, taskId);

    await this.db.transaction(async (tx) => {
      const [task] = await tx
        .select({ id: schema.tasks.id })
        .from(schema.tasks)
        .where(
          and(
            eq(schema.tasks.id, taskId),
            eq(schema.tasks.projectId, projectId),
          ),
        )
        .for('update');
      if (!task) {
        throw new NotFoundException('Tarefa não encontrada.');
      }

      const [label] = await tx
        .select({ id: schema.projectLabels.id })
        .from(schema.projectLabels)
        .where(
          and(
            eq(schema.projectLabels.id, labelId),
            eq(schema.projectLabels.projectId, projectId),
          ),
        );
      if (!label) {
        throw new NotFoundException('Etiqueta não encontrada neste projeto.');
      }

      await tx
        .delete(schema.taskLabels)
        .where(
          and(
            eq(schema.taskLabels.taskId, taskId),
            eq(schema.taskLabels.labelId, labelId),
          ),
        );
    });

    return this.findTaskLabels(taskId);
  }

  async createComment(
    userId: string,
    projectId: string,
    taskId: string,
    content: string,
  ) {
    await this.ensureTaskOwnership(userId, projectId, taskId);
    if (typeof content !== 'string') {
      throw new BadRequestException('Comentário inválido');
    }
    const normalizedContent = content.trim();
    if (!normalizedContent || normalizedContent.length > 2000) {
      throw new BadRequestException('Comentário inválido');
    }
    const [comment] = await this.db
      .insert(schema.taskComments)
      .values({
        id: crypto.randomUUID(),
        taskId,
        userId,
        content: normalizedContent,
      })
      .returning();
    return this.db.query.taskComments.findFirst({
      where: eq(schema.taskComments.id, comment.id),
      with: { author: { columns: { id: true, name: true, image: true } } },
    });
  }

  async updateComment(
    userId: string,
    projectId: string,
    taskId: string,
    commentId: string,
    content: string,
  ) {
    await this.ensureTaskOwnership(userId, projectId, taskId);
    if (
      typeof content !== 'string' ||
      !content.trim() ||
      content.trim().length > 2000
    ) {
      throw new BadRequestException('Comentário inválido');
    }
    const existing = await this.db.query.taskComments.findFirst({
      where: and(
        eq(schema.taskComments.id, commentId),
        eq(schema.taskComments.taskId, taskId),
      ),
      columns: { userId: true },
    });
    if (!existing) throw new NotFoundException('Comentário não encontrado');
    if (existing.userId !== userId)
      throw new ForbiddenException(
        'Você só pode editar os próprios comentários',
      );

    await this.db
      .update(schema.taskComments)
      .set({ content: content.trim() })
      .where(
        and(
          eq(schema.taskComments.id, commentId),
          eq(schema.taskComments.taskId, taskId),
        ),
      );
    return this.db.query.taskComments.findFirst({
      where: eq(schema.taskComments.id, commentId),
      with: { author: { columns: { id: true, name: true, image: true } } },
    });
  }

  async deleteComment(
    userId: string,
    projectId: string,
    taskId: string,
    commentId: string,
  ) {
    await this.ensureTaskOwnership(userId, projectId, taskId);
    const existing = await this.db.query.taskComments.findFirst({
      where: and(
        eq(schema.taskComments.id, commentId),
        eq(schema.taskComments.taskId, taskId),
      ),
      columns: { userId: true },
    });
    if (!existing) throw new NotFoundException('Comentário não encontrado');
    if (existing.userId !== userId)
      throw new ForbiddenException(
        'Você só pode excluir os próprios comentários',
      );
    await this.db
      .delete(schema.taskComments)
      .where(
        and(
          eq(schema.taskComments.id, commentId),
          eq(schema.taskComments.taskId, taskId),
        ),
      );
    return { success: true };
  }

  async create(userId: string, projectId: string, dto: CreateTaskDto) {
    const project = await this.ensureProjectAccess(userId, projectId);
    await this.validateDescriptionLength(project.userId, dto.description);
    const status = dto.status ?? 'todo';
    if (
      !project.columns.some(
        (column) => column.id === status && !column.archivedAt,
      )
    ) {
      throw new BadRequestException(
        'A coluna selecionada não existe neste projeto.',
      );
    }

    return this.db.transaction(async (tx) => {
      await tx
        .update(schema.tasks)
        .set({ position: sql`${schema.tasks.position} + 1` })
        .where(
          and(
            eq(schema.tasks.projectId, projectId),
            eq(schema.tasks.status, status),
            isNull(schema.tasks.archivedAt),
          ),
        );

      const [task] = await tx
        .insert(schema.tasks)
        .values({
          id: crypto.randomUUID(),
          projectId,
          title: dto.title,
          description: dto.description,
          position: 0,
          status,
          priority: dto.priority ?? 'low',
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        })
        .returning();

      await tx.insert(schema.taskAssignees).values({
        taskId: task.id,
        userId,
      });
      const [assignee] = await tx
        .select({
          id: schema.user.id,
          name: schema.user.name,
          image: schema.user.image,
        })
        .from(schema.user)
        .where(eq(schema.user.id, userId));

      await tx.insert(schema.taskActivities).values({
        id: crypto.randomUUID(),
        taskId: task.id,
        userId,
        action: 'created',
        changes: [{ field: 'title', oldValue: null, newValue: task.title }],
      });

      return { ...task, labels: [], assignees: assignee ? [assignee] : [] };
    });
  }

  async setArchived(
    userId: string,
    projectId: string,
    id: string,
    archived: unknown,
    targetColumnId?: string,
  ) {
    if (typeof archived !== 'boolean') {
      throw new BadRequestException('O estado de arquivamento é inválido.');
    }

    await this.ensureProjectAccess(userId, projectId);
    if (archived) {
      const [task] = await this.db
        .update(schema.tasks)
        .set({ archivedAt: new Date(), updatedAt: new Date() })
        .where(
          and(eq(schema.tasks.id, id), eq(schema.tasks.projectId, projectId)),
        )
        .returning();
      if (!task) throw new NotFoundException('Tarefa não encontrada.');
      return { ...task, labels: await this.findTaskLabels(task.id) };
    }

    const restoredTask = await this.db.transaction(
      async (tx) => {
        const [lockedProject] = await tx
          .select({ id: schema.projects.id, columns: schema.projects.columns })
          .from(schema.projects)
          .where(
            and(
              eq(schema.projects.id, projectId),
              isNull(schema.projects.deletedAt),
            ),
          )
          .for('share');
        if (!lockedProject)
          throw new NotFoundException('Projeto não encontrado.');

        const [task] = await tx
          .select()
          .from(schema.tasks)
          .where(
            and(eq(schema.tasks.id, id), eq(schema.tasks.projectId, projectId)),
          )
          .for('update');
        if (!task) throw new NotFoundException('Tarefa não encontrada.');

        const currentColumnIsActive = lockedProject.columns.some(
          (column) => column.id === task.status && !column.archivedAt,
        );
        const targetColumn = targetColumnId
          ? lockedProject.columns.find(
              (column) => column.id === targetColumnId && !column.archivedAt,
            )
          : currentColumnIsActive
            ? lockedProject.columns.find((column) => column.id === task.status)
            : undefined;
        if (!targetColumn) {
          throw new BadRequestException(
            'Selecione uma coluna ativa para restaurar esta tarefa.',
          );
        }

        let position = task.position;
        if (targetColumn.id !== task.status) {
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
          position =
            Math.max(-1, ...destinationTasks.map((item) => item.position)) + 1;
        }

        const now = new Date();
        const [restoredTask] = await tx
          .update(schema.tasks)
          .set({
            status: targetColumn.id,
            position,
            archivedAt: null,
            updatedAt: now,
          })
          .where(
            and(eq(schema.tasks.id, id), eq(schema.tasks.projectId, projectId)),
          )
          .returning();
        if (!restoredTask)
          throw new NotFoundException('Tarefa não encontrada.');
        return restoredTask;
      },
      { isolationLevel: 'serializable' },
    );
    return {
      ...restoredTask,
      labels: await this.findTaskLabels(restoredTask.id),
    };
  }
  async archiveColumnTasks(
    userId: string,
    projectId: string,
    columnId: string,
  ) {
    const project = await this.ensureProjectAccess(userId, projectId);
    if (
      !project.columns.some(
        (column) => column.id === columnId && !column.archivedAt,
      )
    ) {
      throw new BadRequestException(
        'A coluna selecionada nÃ£o existe neste projeto.',
      );
    }

    return this.db.transaction(async (tx) => {
      const archivedAt = new Date();
      const archivedTasks = await tx
        .update(schema.tasks)
        .set({ archivedAt, updatedAt: archivedAt })
        .where(
          and(
            eq(schema.tasks.projectId, projectId),
            eq(schema.tasks.status, columnId),
            isNull(schema.tasks.archivedAt),
          ),
        )
        .returning({ id: schema.tasks.id });

      return {
        count: archivedTasks.length,
        taskIds: archivedTasks.map(({ id }) => id),
      };
    });
  }

  async completeAll(userId: string, projectId: string, columnId: string) {
    return this.db.transaction(async (tx) => {
      const [project] = await tx
        .select({ id: schema.projects.id, columns: schema.projects.columns })
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.id, projectId),
            isNull(schema.projects.deletedAt),
            or(
              eq(schema.projects.userId, userId),
              inArray(
                schema.projects.id,
                tx
                  .select({ projectId: schema.projectMembers.projectId })
                  .from(schema.projectMembers)
                  .where(eq(schema.projectMembers.userId, userId)),
              ),
            ),
          ),
        )
        .for('update');
      if (!project) throw new NotFoundException('Projeto não encontrado.');
      if (
        !project.columns.some(
          (column) => column.id === columnId && !column.archivedAt,
        )
      ) {
        throw new BadRequestException('A coluna selecionada não é válida.');
      }
      const openTasks = await tx
        .select({
          id: schema.tasks.id,
          status: schema.tasks.status,
          position: schema.tasks.position,
        })
        .from(schema.tasks)
        .where(
          and(
            eq(schema.tasks.projectId, projectId),
            eq(schema.tasks.status, columnId),
            isNull(schema.tasks.archivedAt),
            isNull(schema.tasks.completedAt),
          ),
        )
        .orderBy(asc(schema.tasks.position))
        .for('update');
      const completedAt = new Date();
      if (openTasks.length) {
        await tx
          .update(schema.tasks)
          .set({ completedAt, updatedAt: completedAt })
          .where(
            and(
              eq(schema.tasks.projectId, projectId),
              inArray(
                schema.tasks.id,
                openTasks.map(({ id }) => id),
              ),
            ),
          );
      }
      return {
        completedAt,
        tasks: openTasks.map((task) => ({
          ...task,
          previousStatus: task.status,
          previousPosition: task.position,
          completedPosition: task.position,
        })),
      };
    });
  }

  async undoCompleteAll(
    userId: string,
    projectId: string,
    completedAtValue: string,
    snapshots: {
      id: string;
      previousStatus: string;
      previousPosition: number;
    }[],
  ) {
    const completedAt = new Date(completedAtValue);
    if (
      !Number.isFinite(completedAt.getTime()) ||
      completedAt.getTime() > Date.now() ||
      Date.now() - completedAt.getTime() > 10_000
    ) {
      throw new BadRequestException(
        'O prazo para desfazer a conclusão expirou.',
      );
    }
    const ids = snapshots.map(({ id }) => id);
    if (!ids.length || new Set(ids).size !== ids.length)
      throw new BadRequestException(
        'A lista de tarefas para restaurar é inválida.',
      );
    await this.db.transaction(async (tx) => {
      const [project] = await tx
        .select({ id: schema.projects.id, columns: schema.projects.columns })
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.id, projectId),
            isNull(schema.projects.deletedAt),
            or(
              eq(schema.projects.userId, userId),
              inArray(
                schema.projects.id,
                tx
                  .select({ projectId: schema.projectMembers.projectId })
                  .from(schema.projectMembers)
                  .where(eq(schema.projectMembers.userId, userId)),
              ),
            ),
          ),
        )
        .for('update');
      if (!project) throw new NotFoundException('Projeto não encontrado.');
      if (
        snapshots.some(
          ({ previousStatus }) =>
            !project.columns.some((column) => column.id === previousStatus),
        )
      ) {
        throw new BadRequestException(
          'Uma ou mais colunas originais não existem mais.',
        );
      }
      const currentTasks = await tx
        .select({
          id: schema.tasks.id,
          status: schema.tasks.status,
          completedAt: schema.tasks.completedAt,
        })
        .from(schema.tasks)
        .where(
          and(
            eq(schema.tasks.projectId, projectId),
            inArray(schema.tasks.id, ids),
          ),
        )
        .for('update');
      if (
        currentTasks.length !== ids.length ||
        snapshots.some((snapshot) => {
          const task = currentTasks.find(({ id }) => id === snapshot.id);
          return (
            !task ||
            task.status !== snapshot.previousStatus ||
            task.completedAt?.getTime() !== completedAt.getTime()
          );
        })
      )
        throw new BadRequestException(
          'Uma ou mais tarefas foram alteradas depois da conclusão em lote.',
        );
      await tx
        .update(schema.tasks)
        .set({ completedAt: null, updatedAt: new Date() })
        .where(
          and(
            eq(schema.tasks.projectId, projectId),
            inArray(schema.tasks.id, ids),
          ),
        );
    });
    return { success: true };
  }
  async update(
    userId: string,
    projectId: string,
    id: string,
    dto: UpdateTaskDto,
  ) {
    const project = await this.ensureProjectAccess(userId, projectId);
    await this.validateDescriptionLength(project.userId, dto.description);

    const task = await this.db.transaction(async (tx) => {
      const [existingTask] = await tx
        .select()
        .from(schema.tasks)
        .where(
          and(eq(schema.tasks.id, id), eq(schema.tasks.projectId, projectId)),
        )
        .for('update');

      if (!existingTask) {
        throw new NotFoundException('Tarefa não encontrada');
      }

      if (dto.assignedUserIds !== undefined) {
        const assignedUserIds = dto.assignedUserIds;
        if (new Set(assignedUserIds).size !== assignedUserIds.length) {
          throw new BadRequestException('Duplicate assignees are not allowed.');
        }
        const projectMembers = assignedUserIds.length
          ? await tx
              .select({ userId: schema.projectMembers.userId })
              .from(schema.projectMembers)
              .where(
                and(
                  eq(schema.projectMembers.projectId, projectId),
                  inArray(schema.projectMembers.userId, assignedUserIds),
                ),
              )
          : [];
        const allowedIds = new Set([
          project.userId,
          ...projectMembers.map(({ userId: memberId }) => memberId),
        ]);
        if (
          assignedUserIds.some(
            (assignedUserId) => !allowedIds.has(assignedUserId),
          )
        ) {
          throw new BadRequestException(
            'Every assignee must belong to the project.',
          );
        }
        await tx
          .delete(schema.taskAssignees)
          .where(eq(schema.taskAssignees.taskId, id));
        if (assignedUserIds.length) {
          await tx.insert(schema.taskAssignees).values(
            assignedUserIds.map((assignedUserId) => ({
              taskId: id,
              userId: assignedUserId,
            })),
          );
        }
      }

      if (dto.status) {
        const targetColumn = project.columns.find(
          (column) => column.id === dto.status,
        );
        if (
          !targetColumn ||
          (targetColumn.archivedAt && targetColumn.id !== existingTask.status)
        ) {
          throw new BadRequestException(
            'A coluna selecionada não existe neste projeto.',
          );
        }
      }

      let expectedUpdatedAt: Date | undefined;
      if (
        dto.description !== undefined &&
        dto.expectedUpdatedAt === undefined
      ) {
        throw new BadRequestException(
          'A versão da tarefa é obrigatória para atualizar sua descrição.',
        );
      }
      if (dto.expectedUpdatedAt !== undefined) {
        if (Number.isNaN(new Date(dto.expectedUpdatedAt).getTime())) {
          throw new BadRequestException('A versão da tarefa é inválida.');
        }
        expectedUpdatedAt = new Date(dto.expectedUpdatedAt);
        if (existingTask.updatedAt.getTime() !== expectedUpdatedAt.getTime()) {
          throw new ConflictException(
            'A tarefa foi atualizada por outra pessoa. Recarregue-a antes de salvar.',
          );
        }
      }

      const changes = this.getUpdateActivityChanges(
        existingTask,
        dto,
        project.columns,
      );

      const dueDate = dto.dueDate;
      const taskFields = {
        ...(dto.title === undefined ? {} : { title: dto.title }),
        ...(dto.description === undefined
          ? {}
          : { description: dto.description }),
        ...(dto.status === undefined ? {} : { status: dto.status }),
        ...(dto.priority === undefined ? {} : { priority: dto.priority }),
      };

      const completedAt =
        dto.completedAt === undefined
          ? existingTask.completedAt
          : dto.completedAt === null
            ? null
            : new Date(dto.completedAt);

      const [task] = await tx
        .update(schema.tasks)
        .set({
          ...taskFields,
          ...(dueDate === undefined
            ? {}
            : { dueDate: dueDate === null ? null : new Date(dueDate) }),
          completedAt,
          updatedAt: new Date(),
        })
        .where(
          and(eq(schema.tasks.id, id), eq(schema.tasks.projectId, projectId)),
        )
        .returning();

      if (!task) {
        if (expectedUpdatedAt) {
          throw new ConflictException(
            'A tarefa foi atualizada por outra pessoa. Recarregue-a antes de salvar.',
          );
        }
        throw new NotFoundException('Tarefa não encontrada');
      }

      if (changes.length > 0) {
        await tx.insert(schema.taskActivities).values({
          id: crypto.randomUUID(),
          taskId: task.id,
          userId,
          action: 'updated',
          changes,
        });
      }

      return task;
    });

    return {
      ...task,
      labels: await this.findTaskLabels(task.id),
      assignees: await this.findTaskAssignees(task.id),
    };
  }

  async remove(userId: string, projectId: string, id: string) {
    await this.ensureProjectAccess(userId, projectId);

    const [task] = await this.db
      .delete(schema.tasks)
      .where(
        and(eq(schema.tasks.id, id), eq(schema.tasks.projectId, projectId)),
      )
      .returning();

    if (!task) {
      throw new NotFoundException('Tarefa não encontrada');
    }

    return task;
  }

  private getUpdateActivityChanges(
    existingTask: typeof schema.tasks.$inferSelect,
    dto: UpdateTaskDto,
    columns: { id: string; name: string }[],
  ): TaskActivityChange[] {
    const changes: TaskActivityChange[] = [];
    const addChange = (
      field: TaskActivityChange['field'],
      oldValue: string | null,
      newValue: string | null,
    ) => {
      if (oldValue !== newValue) {
        changes.push({ field, oldValue, newValue });
      }
    };

    if (dto.title !== undefined) {
      addChange('title', existingTask.title, dto.title);
    }

    if (dto.description !== undefined) {
      addChange('description', existingTask.description, dto.description);
    }

    if (dto.priority !== undefined) {
      const priorityLabels = {
        low: 'Baixa',
        medium: 'Média',
        high: 'Alta',
      } as const;
      addChange(
        'priority',
        priorityLabels[existingTask.priority],
        priorityLabels[dto.priority],
      );
    }

    if (dto.dueDate !== undefined) {
      const oldValue = existingTask.dueDate?.toISOString() ?? null;
      const newValue =
        dto.dueDate === null ? null : new Date(dto.dueDate).toISOString();
      addChange('dueDate', oldValue, newValue);
    }

    if (dto.status !== undefined && dto.status !== existingTask.status) {
      const columnLabel = (columnId: string) =>
        columns.find((column) => column.id === columnId)?.name ?? columnId;
      addChange(
        'status',
        columnLabel(existingTask.status),
        columnLabel(dto.status),
      );
    }

    return changes;
  }

  private async ensureProjectAccess(userId: string, projectId: string) {
    const project = await this.db.query.projects.findFirst({
      where: and(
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
      columns: { id: true, userId: true, columns: true },
    });

    if (!project) {
      throw new NotFoundException('Projeto não encontrado');
    }

    return project;
  }

  private async validateDescriptionLength(
    userId: string,
    description: unknown,
  ) {
    if (description === undefined || description === null) return;
    if (typeof description !== 'string') {
      throw new BadRequestException('A descrição da tarefa é inválida.');
    }

    const [account] = await this.db
      .select({ plan: schema.user.plan })
      .from(schema.user)
      .where(eq(schema.user.id, userId));

    if (!account) {
      throw new NotFoundException('Conta não encontrada.');
    }

    const descriptionLimit = account.plan === 'premium' ? 10000 : 2000;
    if (description.length > descriptionLimit) {
      const planName = account.plan === 'premium' ? 'Premium' : 'Free';
      throw new BadRequestException(
        `A descrição da tarefa deve ter no máximo ${descriptionLimit} caracteres no plano ${planName}.`,
      );
    }
  }

  private async findTaskLabels(taskId: string) {
    const assignedLabels = await this.db.query.taskLabels.findMany({
      where: eq(schema.taskLabels.taskId, taskId),
      with: {
        label: {
          columns: {
            id: true,
            projectId: true,
            name: true,
            color: true,
            textColor: true,
          },
        },
      },
    });
    return assignedLabels.map(({ label }) => label);
  }

  private async findTaskAssignees(taskId: string) {
    const rows = await this.db.query.taskAssignees.findMany({
      where: eq(schema.taskAssignees.taskId, taskId),
      with: { user: { columns: { id: true, name: true, image: true } } },
    });
    return rows.map(({ user: assignedUser }) => assignedUser);
  }

  private async ensureTaskOwnership(
    userId: string,
    projectId: string,
    taskId: string,
  ) {
    await this.ensureProjectAccess(userId, projectId);
    const task = await this.db.query.tasks.findFirst({
      where: and(
        eq(schema.tasks.id, taskId),
        eq(schema.tasks.projectId, projectId),
      ),
      columns: { id: true },
    });
    if (!task) throw new NotFoundException('Tarefa não encontrada');
  }
}
