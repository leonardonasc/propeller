import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { and, eq, isNull, isNotNull, count, inArray, max, ne, sql, lte } from 'drizzle-orm';

import { CreateProjectDto } from './dto/create-project.dto.js';
import { ProjectColumnDto } from './dto/project-column.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';
import { DATABASE_CONNECTION } from '../database/database-connection.js';
import * as schema from '../database/schema/index.js';
import { canCreateCustomColumn, canCreateProject } from './project-limits.js';

@Injectable()
export class ProjectsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ProjectsService.name);
  private readonly deletionTimers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
  ) { }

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
        this.schedulePermanentDelete(project.id, project.userId, project.deletedAt);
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
    return this.db.query.projects.findMany({
      where: and(
        eq(schema.projects.userId, userId),
        isNull(schema.projects.deletedAt),
        archived ? isNotNull(schema.projects.archivedAt) : isNull(schema.projects.archivedAt),
      ),
      orderBy: (projects, { desc }) => [desc(projects.updatedAt)],
      with: { 
        tasks: true,
      },
    });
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

  async findOne(userId: string, id: string) {
  const project = await this.db.query.projects.findFirst({
    where: and(
      eq(schema.projects.id, id),
      eq(schema.projects.userId, userId),
      isNull(schema.projects.deletedAt),
    ),

    with: {
      tasks: true,
    },
  })

  if (!project) {
    throw new NotFoundException("Projeto não encontrado")
  }

  return project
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

      const [project] = await tx
        .insert(schema.projects)
        .values({
          id: crypto.randomUUID(),
          userId,
          name: dto.name,
          description: dto.description,
          position: (lastProject?.position ?? -1) + 1,
        })
        .returning();

      return project;
    });
  }

  async reorder(userId: string, ids: string[], archived: boolean) {
    if (ids.length === 0) {
      throw new BadRequestException('A lista de projetos não pode ficar vazia.');
    }

    const requestedIds = new Set(ids);
    if (requestedIds.size !== ids.length) {
      throw new BadRequestException('A lista de projetos contém IDs duplicados.');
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
        archived ? isNotNull(schema.projects.archivedAt) : isNull(schema.projects.archivedAt),
      );
      const existingProjects = await tx
        .select({ id: schema.projects.id })
        .from(schema.projects)
        .where(projectFilter)
        .for('update');
      const existingIds = new Set(existingProjects.map((project) => project.id));

      if (
        ids.length !== existingIds.size ||
        ids.some((id) => !existingIds.has(id))
      ) {
        throw new BadRequestException(
          'A ordem deve incluir todos os projetos da lista atual e somente esses projetos.',
        );
      }

      const positions = ids.map((id, position) => sql`WHEN ${id} THEN ${position}`);
      await tx
        .update(schema.projects)
        .set({
          position: sql<number>`CASE ${schema.projects.id} ${sql.join(positions, sql` `)} END`,
        })
        .where(and(projectFilter, inArray(schema.projects.id, ids)));
    });

    return { success: true };
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateProjectDto,
  ) {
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
        archivedAt: dto.archivedAt === null ? null : dto.archivedAt ? new Date(dto.archivedAt) : undefined,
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
    const name = dto.name.trim();
    if (!name) {
      throw new BadRequestException('O nome da coluna não pode ficar vazio.');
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

      const column = {
        id: crypto.randomUUID(),
        name,
        position: project.columns.length,
        isCustom: true,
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
    const name = dto.name.trim();
    if (!name) {
      throw new BadRequestException('O nome da coluna não pode ficar vazio.');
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

      const renamedColumn = { ...column, name };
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

  async remove(userId: string, id: string) {
    const [project] = await this.softDeleteMany(userId, [id]);
    return project;
  }

  async removeMany(userId: string, ids: string[], archived?: boolean) {
    return this.softDeleteMany(userId, ids, archived);
  }

  async restoreMany(userId: string, entries: { id: string; deletedAt: string }[]) {
    if (entries.length === 0) {
      throw new BadRequestException('Selecione ao menos um projeto para restaurar.');
    }
    const ids = entries.map((entry) => entry.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('A lista de projetos contém IDs duplicados.');
    }
    const expectedDeletionTimes = new Map(
      entries.map((entry) => [entry.id, new Date(entry.deletedAt).getTime()]),
    );
    if ([...expectedDeletionTimes.values()].some((time) => !Number.isFinite(time))) {
      throw new BadRequestException('O prazo de restauração informado é inválido.');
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
        throw new BadRequestException('O prazo para restaurar um ou mais projetos expirou.');
      }

      const activeRestorations = projects.filter((project) => !project.archivedAt);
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
      throw new BadRequestException('A ação de arquivamento não é válida para a lista selecionada.');
    }
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('A lista de projetos contém IDs duplicados.');
    }

    await this.db.transaction(async (tx) => {
      const [account] = await tx
        .select({ plan: schema.user.plan })
        .from(schema.user)
        .where(eq(schema.user.id, userId))
        .for('update');
      if (!account) throw new NotFoundException('Conta não encontrada.');

      const projects = await tx
        .select({ id: schema.projects.id, archivedAt: schema.projects.archivedAt })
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
        throw new BadRequestException('Um ou mais projetos não pertencem a esta lista.');
      }
      if (
        sourceArchived !== undefined &&
        projects.some((project) => sourceArchived !== (project.archivedAt !== null))
      ) {
        throw new BadRequestException('Um ou mais projetos não correspondem à aba selecionada.');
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
        ids.forEach((id, index) => updates.push({ id, position: firstPosition + index }));
      }

      const updateValues = archived
        ? { archivedAt: new Date(), updatedAt: new Date() }
        : {
            archivedAt: null,
            updatedAt: new Date(),
            position: sql<number>`CASE ${schema.projects.id} ${sql.join(
              updates.map(({ id, position }) => sql`WHEN ${id} THEN ${position}`),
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
      throw new BadRequestException('Selecione ao menos um projeto para excluir.');
    }
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('A lista de projetos contém IDs duplicados.');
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
        throw new NotFoundException('Um ou mais projetos não foram encontrados.');
      }
      if (
        sourceArchived !== undefined &&
        projects.some((project) => sourceArchived !== (project.archivedAt !== null))
      ) {
        throw new BadRequestException('Um ou mais projetos não correspondem à aba selecionada.');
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
}
