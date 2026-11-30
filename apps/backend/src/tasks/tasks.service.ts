
import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, max, ne, sql } from 'drizzle-orm';
import { UpdateTaskDto } from './dto/update-task.dto.js';
import { CreateTaskDto } from './dto/create-task.dto.js';
import { DATABASE_CONNECTION } from '../database/database-connection.js';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../database/schema/index.js';

@Injectable()
export class TasksService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
  ) { }

  async findAll(userId: string, projectId: string) {
    await this.ensureProjectOwnership(userId, projectId);

    return this.db.query.tasks.findMany({
      where: eq(schema.tasks.projectId, projectId),
      orderBy: (tasks, { asc }) => [
        asc(tasks.status),
        asc(tasks.position),
      ],
    });
  }

  async findOne(userId: string, projectId: string, id: string) {
    await this.ensureProjectOwnership(userId, projectId);

    const task = await this.db.query.tasks.findFirst({
      where: and(
        eq(schema.tasks.id, id),
        eq(schema.tasks.projectId, projectId),
      ),
    });

    if (!task) {
      throw new NotFoundException('Tarefa não encontrada');
    }

    return task;
  }

  async findComments(userId: string, projectId: string, taskId: string) {
    await this.ensureTaskOwnership(userId, projectId, taskId);
    return this.db.query.taskComments.findMany({
      where: eq(schema.taskComments.taskId, taskId),
      orderBy: (comments, { asc }) => [asc(comments.createdAt)],
      with: { author: { columns: { id: true, name: true, image: true } } },
    });
  }

  async createComment(userId: string, projectId: string, taskId: string, content: string) {
    await this.ensureTaskOwnership(userId, projectId, taskId);
    if (typeof content !== 'string') {
      throw new BadRequestException('Comentário inválido');
    }
    const normalizedContent = content.trim();
    if (!normalizedContent || normalizedContent.length > 2000) {
      throw new BadRequestException('Comentário inválido');
    }
    const [comment] = await this.db.insert(schema.taskComments).values({
      id: crypto.randomUUID(), taskId, userId, content: normalizedContent,
    }).returning();
    return this.db.query.taskComments.findFirst({
      where: eq(schema.taskComments.id, comment.id),
      with: { author: { columns: { id: true, name: true, image: true } } },
    });
  }

  async updateComment(userId: string, projectId: string, taskId: string, commentId: string, content: string) {
    await this.ensureTaskOwnership(userId, projectId, taskId);
    if (typeof content !== 'string' || !content.trim() || content.trim().length > 2000) {
      throw new BadRequestException('Comentário inválido');
    }
    const existing = await this.db.query.taskComments.findFirst({
      where: and(eq(schema.taskComments.id, commentId), eq(schema.taskComments.taskId, taskId)),
      columns: { userId: true },
    });
    if (!existing) throw new NotFoundException('Comentário não encontrado');
    if (existing.userId !== userId) throw new ForbiddenException('Você só pode editar os próprios comentários');

    await this.db.update(schema.taskComments)
      .set({ content: content.trim() })
      .where(and(eq(schema.taskComments.id, commentId), eq(schema.taskComments.taskId, taskId)));
    return this.db.query.taskComments.findFirst({
      where: eq(schema.taskComments.id, commentId),
      with: { author: { columns: { id: true, name: true, image: true } } },
    });
  }

  async deleteComment(userId: string, projectId: string, taskId: string, commentId: string) {
    await this.ensureTaskOwnership(userId, projectId, taskId);
    const existing = await this.db.query.taskComments.findFirst({
      where: and(eq(schema.taskComments.id, commentId), eq(schema.taskComments.taskId, taskId)),
      columns: { userId: true },
    });
    if (!existing) throw new NotFoundException('Comentário não encontrado');
    if (existing.userId !== userId) throw new ForbiddenException('Você só pode excluir os próprios comentários');
    await this.db.delete(schema.taskComments).where(and(eq(schema.taskComments.id, commentId), eq(schema.taskComments.taskId, taskId)));
    return { success: true };
  }

  async create(userId: string, projectId: string, dto: CreateTaskDto) {
    const project = await this.ensureProjectOwnership(userId, projectId);
    const status = dto.status ?? 'todo';
    if (!project.columns.some((column) => column.id === status)) {
      throw new BadRequestException('A coluna selecionada não existe neste projeto.');
    }

    return this.db.transaction(async (tx) => {
      await tx.update(schema.tasks)
        .set({ position: sql`${schema.tasks.position} + 1` })
        .where(and(eq(schema.tasks.projectId, projectId), eq(schema.tasks.status, status)));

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

      return task;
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
            eq(schema.projects.userId, userId),
            isNull(schema.projects.deletedAt),
          ),
        )
        .for('update');

      if (!project) throw new NotFoundException('Projeto não encontrado.');
      if (!project.columns.some((column) => column.id === 'completed')) {
        throw new BadRequestException('Este projeto não tem uma coluna de tarefas concluídas.');
      }
      if (
        columnId === 'completed' ||
        !project.columns.some((column) => column.id === columnId)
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
          ),
        )
        .orderBy(asc(schema.tasks.position))
        .for('update');

      const completedAt = new Date();
      if (openTasks.length === 0) return { completedAt, tasks: [] };

      const [lastCompletedTask] = await tx
        .select({ position: max(schema.tasks.position) })
        .from(schema.tasks)
        .where(
          and(
            eq(schema.tasks.projectId, projectId),
            eq(schema.tasks.status, 'completed'),
          ),
        );
      const firstCompletedPosition = (lastCompletedTask?.position ?? -1) + 1;
      const completedPositions = openTasks.map(
        (_, index) => firstCompletedPosition + index,
      );
      const positionCases = openTasks.map(
        (task, index) => sql`WHEN ${task.id} THEN ${completedPositions[index]}`,
      );

      await tx
        .update(schema.tasks)
        .set({
          status: 'completed',
          position: sql<number>`CASE ${schema.tasks.id} ${sql.join(
            positionCases,
            sql` `,
          )} ELSE ${schema.tasks.position} END`,
          updatedAt: completedAt,
        })
        .where(
          and(
            eq(schema.tasks.projectId, projectId),
            inArray(schema.tasks.id, openTasks.map((task) => task.id)),
          ),
        );

      return {
        completedAt,
        tasks: openTasks.map((task, index) => ({
          id: task.id,
          previousStatus: task.status,
          previousPosition: task.position,
          completedPosition: firstCompletedPosition + index,
        })),
      };
    });
  }

  async undoCompleteAll(
    userId: string,
    projectId: string,
    completedAtValue: string,
    snapshots: { id: string; previousStatus: string; previousPosition: number }[],
  ) {
    const completedAt = new Date(completedAtValue);
    if (
      Number.isNaN(completedAt.getTime()) ||
      completedAt.getTime() > Date.now() ||
      Date.now() - completedAt.getTime() > 10_000
    ) {
      throw new BadRequestException('O prazo para desfazer a conclusão expirou.');
    }

    const ids = snapshots.map((snapshot) => snapshot.id);
    if (ids.length === 0 || new Set(ids).size !== ids.length) {
      throw new BadRequestException('A lista de tarefas para restaurar é inválida.');
    }

    await this.db.transaction(async (tx) => {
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
      if (!project) throw new NotFoundException('Projeto não encontrado.');

      if (
        snapshots.some(
          (snapshot) =>
            snapshot.previousStatus === 'completed' ||
            !project.columns.some((column) => column.id === snapshot.previousStatus),
        )
      ) {
        throw new BadRequestException('Uma ou mais colunas originais não existem mais.');
      }

      const projectTasks = await tx
        .select({
          id: schema.tasks.id,
          status: schema.tasks.status,
          position: schema.tasks.position,
          updatedAt: schema.tasks.updatedAt,
        })
        .from(schema.tasks)
        .where(eq(schema.tasks.projectId, projectId))
        .for('update');
      const currentTasks = new Map(projectTasks.map((task) => [task.id, task]));

      if (
        snapshots.some((snapshot) => {
          const task = currentTasks.get(snapshot.id);
          return (
            !task ||
            task.status !== 'completed' ||
            task.updatedAt.getTime() !== completedAt.getTime()
          );
        })
      ) {
        throw new BadRequestException(
          'Uma ou mais tarefas foram alteradas depois da conclusão em lote.',
        );
      }

      const restorePositions: { id: string; status: string; position: number }[] = [];
      const shiftedPositions: { id: string; position: number }[] = [];
      const statuses = new Set(snapshots.map((snapshot) => snapshot.previousStatus));
      for (const status of statuses) {
        const statusSnapshots = snapshots
          .filter((snapshot) => snapshot.previousStatus === status)
          .sort((first, second) => first.previousPosition - second.previousPosition);
        const snapshotIds = new Set(statusSnapshots.map((snapshot) => snapshot.id));
        for (const task of projectTasks) {
          if (task.status !== status || snapshotIds.has(task.id)) continue;
          let position = task.position;
          for (const snapshot of statusSnapshots) {
            if (snapshot.previousPosition <= position) position += 1;
          }
          if (position !== task.position) shiftedPositions.push({ id: task.id, position });
        }

        statusSnapshots.forEach((snapshot) => {
          restorePositions.push({
            id: snapshot.id,
            status,
            position: snapshot.previousPosition,
          });
        });
      }

      const statusCases = restorePositions.map(
        (task) => sql`WHEN ${task.id} THEN ${task.status}`,
      );
      const positionCases = [...restorePositions, ...shiftedPositions].map(
        (task) => sql`WHEN ${task.id} THEN ${task.position}`,
      );
      const changedIds = [...restorePositions, ...shiftedPositions].map((task) => task.id);
      await tx
        .update(schema.tasks)
        .set({
          status: sql<string>`CASE ${schema.tasks.id} ${sql.join(
            statusCases,
            sql` `,
          )} ELSE ${schema.tasks.status} END`,
          position: sql<number>`CASE ${schema.tasks.id} ${sql.join(
            positionCases,
            sql` `,
          )} ELSE ${schema.tasks.position} END`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.tasks.projectId, projectId),
            inArray(schema.tasks.id, changedIds),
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
    const project = await this.ensureProjectOwnership(userId, projectId);

    if (dto.status && !project.columns.some((column) => column.id === dto.status)) {
      throw new BadRequestException('A coluna selecionada não existe neste projeto.');
    }

    const existingTask = await this.db.query.tasks.findFirst({
      where: and(
        eq(schema.tasks.id, id),
        eq(schema.tasks.projectId, projectId),
      ),
    });

    if (!existingTask) {
      throw new NotFoundException('Tarefa não encontrada');
    }

    const [task] = await this.db
      .update(schema.tasks)
      .set({
        ...dto,
        dueDate:
          dto.dueDate === null
            ? null
            : dto.dueDate
              ? new Date(dto.dueDate)
              : null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.tasks.id, id),
          eq(schema.tasks.projectId, projectId),
        ),
      )
      .returning();

    return task;
  }

  async remove(userId: string, projectId: string, id: string) {
    await this.ensureProjectOwnership(userId, projectId);

    const [task] = await this.db
      .delete(schema.tasks)
      .where(
        and(
          eq(schema.tasks.id, id),
          eq(schema.tasks.projectId, projectId),
        ),
      )
      .returning();

    if (!task) {
      throw new NotFoundException('Tarefa não encontrada');
    }

    return task;
  }

  private async ensureProjectOwnership(userId: string, projectId: string) {
    const project = await this.db.query.projects.findFirst({
      where: and(
        eq(schema.projects.id, projectId),
        eq(schema.projects.userId, userId),
        isNull(schema.projects.deletedAt),
      ),
      columns: { id: true, columns: true },
    });

    if (!project) {
      throw new NotFoundException('Projeto não encontrado');
    }

    return project;
  }

  private async ensureTaskOwnership(userId: string, projectId: string, taskId: string) {
    await this.ensureProjectOwnership(userId, projectId);
    const task = await this.db.query.tasks.findFirst({
      where: and(eq(schema.tasks.id, taskId), eq(schema.tasks.projectId, projectId)),
      columns: { id: true },
    });
    if (!task) throw new NotFoundException('Tarefa não encontrada');
  }
}
