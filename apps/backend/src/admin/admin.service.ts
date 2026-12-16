import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, isNull, ne, or } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE_CONNECTION } from '../database/database-connection.js';
import * as schema from '../database/schema/index.js';
import { UpdateAdminUserDto } from './dto/update-admin-user.dto.js';
import {
  isUsernameUniqueViolation,
  isValidUsername,
  normalizeUsername,
} from '../users/username.js';

@Injectable()
export class AdminService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async listUsers(page: number, pageSize: number, search = '') {
    const offset = (page - 1) * pageSize;
    const filter = search.trim()
      ? or(
          ilike(schema.user.name, `%${search.trim()}%`),
          ilike(schema.user.email, `%${search.trim()}%`),
        )
      : undefined;
    const activeFilter = filter;
    const [users, [{ total }]] = await Promise.all([
      this.db
        .select({
          id: schema.user.id,
          name: schema.user.name,
          username: schema.user.username,
          email: schema.user.email,
          role: schema.user.role,
          plan: schema.user.plan,
          isBanned: schema.user.isBanned,
          bannedUntil: schema.user.bannedUntil,
          deletedAt: schema.user.deletedAt,
          createdAt: schema.user.createdAt,
        })
        .from(schema.user)
        .where(activeFilter)
        .orderBy(desc(schema.user.createdAt))
        .limit(pageSize)
        .offset(offset),
      this.db.select({ total: count() }).from(schema.user).where(activeFilter),
    ]);
    return { users, total, page, pageSize };
  }

  async getUser(id: string) {
    const [user] = await this.db
      .select({
        id: schema.user.id,
        name: schema.user.name,
        username: schema.user.username,
        email: schema.user.email,
        role: schema.user.role,
        plan: schema.user.plan,
        image: schema.user.image,
        isBanned: schema.user.isBanned,
        bannedUntil: schema.user.bannedUntil,
        deletedAt: schema.user.deletedAt,
        createdAt: schema.user.createdAt,
      })
      .from(schema.user)
      .where(eq(schema.user.id, id));
    if (!user) throw new NotFoundException('Usuário não encontrado');
    const [projects, taskActivity, commentActivity, calendarActivity] =
      await Promise.all([
        this.db.query.projects.findMany({
          where: and(
            eq(schema.projects.userId, id),
            isNull(schema.projects.deletedAt),
          ),
          with: { tasks: true },
          orderBy: (project, { desc: sortDesc }) => [
            sortDesc(project.createdAt),
          ],
        }),
        this.db
          .select({
            at: schema.taskActivities.createdAt,
            action: schema.taskActivities.action,
          })
          .from(schema.taskActivities)
          .where(eq(schema.taskActivities.userId, id))
          .orderBy(desc(schema.taskActivities.createdAt))
          .limit(1),
        this.db
          .select({ at: schema.taskComments.createdAt })
          .from(schema.taskComments)
          .where(eq(schema.taskComments.userId, id))
          .orderBy(desc(schema.taskComments.createdAt))
          .limit(1),
        this.db
          .select({ at: schema.calendarEvents.updatedAt })
          .from(schema.calendarEvents)
          .where(eq(schema.calendarEvents.userId, id))
          .orderBy(desc(schema.calendarEvents.updatedAt))
          .limit(1),
      ]);
    const candidates = [
      ...taskActivity.map((activity) => ({
        at: activity.at,
        action:
          activity.action === 'created'
            ? 'criou uma tarefa'
            : 'atualizou uma tarefa',
      })),
      ...commentActivity.map((activity) => ({
        at: activity.at,
        action: 'comentou em uma tarefa',
      })),
      ...calendarActivity.map((activity) => ({
        at: activity.at,
        action: 'alterou um evento da agenda',
      })),
    ].sort((first, second) => second.at.getTime() - first.at.getTime());
    const latestActivity = candidates[0];
    return {
      ...user,
      projects,
      lastActivity: latestActivity
        ? { at: latestActivity.at, action: latestActivity.action }
        : null,
    };
  }

  async resetUserAvatar(id: string) {
    const [updated] = await this.db
      .update(schema.user)
      .set({ image: null, updatedAt: new Date() })
      .where(eq(schema.user.id, id))
      .returning({ image: schema.user.image });
    if (!updated) throw new NotFoundException('Usuário não encontrado');
    return updated;
  }

  async updateUser(adminId: string, id: string, dto: UpdateAdminUserDto) {
    if (
      adminId === id &&
      (dto.role === 'user' || dto.isBanned === true || Boolean(dto.bannedUntil))
    ) {
      throw new BadRequestException(
        'Não é possível remover o próprio acesso de administrador.',
      );
    }
    const [existing] = await this.db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.id, id));
    if (!existing) throw new NotFoundException('Usuário não encontrado');

    const updates: Partial<typeof schema.user.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (dto.name !== undefined) updates.name = dto.name.trim();
    if (dto.email !== undefined) updates.email = dto.email.trim().toLowerCase();
    if (dto.role !== undefined) updates.role = dto.role;
    if (dto.plan !== undefined) updates.plan = dto.plan;
    if (dto.isBanned !== undefined) updates.isBanned = dto.isBanned;
    if (dto.isBanned === false) {
      updates.bannedUntil = null;
      updates.deletedAt = null;
    } else if (dto.bannedUntil !== undefined) {
      if (dto.bannedUntil === null || dto.bannedUntil === '')
        updates.bannedUntil = null;
      else {
        const date = new Date(dto.bannedUntil);
        if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
          throw new BadRequestException(
            'A data de banimento temporário deve estar no futuro.',
          );
        }
        updates.bannedUntil = date;
        updates.isBanned = true;
      }
    }

    const [updated] = await this.db
      .update(schema.user)
      .set(updates)
      .where(eq(schema.user.id, id))
      .returning({
        id: schema.user.id,
        name: schema.user.name,
        username: schema.user.username,
        email: schema.user.email,
        role: schema.user.role,
        plan: schema.user.plan,
        isBanned: schema.user.isBanned,
        bannedUntil: schema.user.bannedUntil,
        deletedAt: schema.user.deletedAt,
        createdAt: schema.user.createdAt,
      });
    return updated;
  }

  async updateUsername(id: string, rawUsername: unknown) {
    const username = normalizeUsername(rawUsername);
    if (!isValidUsername(username)) {
      throw new BadRequestException(
        'O @ deve ter 3 a 20 caracteres: letras minúsculas, números ou _.',
      );
    }

    const [existingUser] = await this.db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.id, id));
    if (!existingUser) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    const [duplicate] = await this.db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(and(eq(schema.user.username, username), ne(schema.user.id, id)))
      .limit(1);
    if (duplicate) {
      throw new ConflictException('Este @ já está em uso.');
    }

    try {
      const [updated] = await this.db
        .update(schema.user)
        .set({ username, updatedAt: new Date() })
        .where(eq(schema.user.id, id))
        .returning({ username: schema.user.username });
      if (!updated) {
        throw new NotFoundException('Usuário não encontrado.');
      }
      return updated;
    } catch (error) {
      if (isUsernameUniqueViolation(error)) {
        throw new ConflictException('Este @ já está em uso.');
      }
      throw error;
    }
  }

  async updateProjectColumnColor(id: string, enabled: unknown) {
    if (typeof enabled !== 'boolean') {
      throw new BadRequestException('Informe se a cor deve estar ativa.');
    }

    return this.db.transaction(async (tx) => {
      const [option] = await tx
        .select()
        .from(schema.projectColumnOptions)
        .where(
          and(
            eq(schema.projectColumnOptions.id, id),
            eq(schema.projectColumnOptions.kind, 'color'),
          ),
        )
        .limit(1);
      if (!option) {
        throw new NotFoundException('Cor de coluna nÃ£o encontrada.');
      }

      const colors = await tx
        .select()
        .from(schema.projectColumnOptions)
        .where(eq(schema.projectColumnOptions.kind, 'color'))
        .orderBy(asc(schema.projectColumnOptions.id))
        .for('update');
      if (
        !enabled &&
        option.enabled &&
        colors.filter((color) => color.enabled).length === 1
      ) {
        throw new BadRequestException(
          'Mantenha ao menos uma cor disponÃ­vel para as colunas.',
        );
      }

      const [updated] = await tx
        .update(schema.projectColumnOptions)
        .set({ enabled, updatedAt: new Date() })
        .where(
          and(
            eq(schema.projectColumnOptions.id, id),
            eq(schema.projectColumnOptions.kind, 'color'),
          ),
        )
        .returning();
      return updated;
    });
  }

  async softDeleteUser(adminId: string, id: string) {
    if (adminId === id)
      throw new BadRequestException(
        'Não é possível excluir a própria conta de administrador.',
      );
    const [deleted] = await this.db
      .update(schema.user)
      .set({
        deletedAt: new Date(),
        isBanned: true,
        updatedAt: new Date(),
      })
      .where(eq(schema.user.id, id))
      .returning({ id: schema.user.id });
    if (!deleted)
      throw new NotFoundException('Usuário não encontrado ou já excluído.');
    return { success: true };
  }

  async permanentlyDeleteUser(adminId: string, id: string) {
    if (adminId === id)
      throw new BadRequestException(
        'Não é possível excluir a própria conta de administrador.',
      );
    const [deleted] = await this.db
      .delete(schema.user)
      .where(eq(schema.user.id, id))
      .returning({ id: schema.user.id });
    if (!deleted) throw new NotFoundException('Usuário não encontrado.');
    return { success: true };
  }
}
