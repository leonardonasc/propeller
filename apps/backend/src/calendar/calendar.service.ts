import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, gte, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE_CONNECTION } from '../database/database-connection.js';
import { RealtimePublisherService } from '../realtime/realtime-publisher.service.js';
import * as schema from '../database/schema/index.js';

const reminderOffsets = [0, 5, 10, 15, 30, 60, 1440];
type EventInput = {
  title: string;
  description?: string | null;
  startsAt: string;
  endsAt: string;
  allDay?: boolean;
  visibility?: 'personal' | 'shared';
  projectId?: string | null;
  categoryId?: string | null;
  reminderMinutes?: number | null;
};

@Injectable()
export class CalendarService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
    private readonly realtime: RealtimePublisherService,
  ) {}

  async list(userId: string, from?: string, to?: string) {
    const fromDate = this.parseDate(from, 'início do intervalo');
    const toDate = this.parseDate(to, 'fim do intervalo');
    if (fromDate && toDate && toDate <= fromDate) {
      throw new BadRequestException(
        'O fim do intervalo precisa ser posterior ao início.',
      );
    }
    const memberProjects = this.db
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .leftJoin(
        schema.projectMembers,
        eq(schema.projectMembers.projectId, schema.projects.id),
      )
      .where(
        and(
          isNull(schema.projects.deletedAt),
          or(
            eq(schema.projects.userId, userId),
            eq(schema.projectMembers.userId, userId),
          ),
        ),
      );
    const filters = [
      or(
        and(
          eq(schema.calendarEvents.visibility, 'personal'),
          eq(schema.calendarEvents.userId, userId),
        ),
        and(
          eq(schema.calendarEvents.visibility, 'shared'),
          inArray(schema.calendarEvents.projectId, memberProjects),
        ),
      )!,
    ];
    if (toDate) filters.push(lt(schema.calendarEvents.startsAt, toDate));
    if (fromDate)
      filters.push(
        or(
          isNull(schema.calendarEvents.endsAt),
          gte(schema.calendarEvents.endsAt, fromDate),
        )!,
      );

    const rows = await this.db
      .select({
        event: schema.calendarEvents,
        category: schema.calendarCategories,
        projectName: schema.projects.name,
        projectOwnerId: schema.projects.userId,
        reminderMinutes: schema.calendarReminders.minutesBefore,
      })
      .from(schema.calendarEvents)
      .leftJoin(
        schema.calendarEventCategories,
        and(
          eq(schema.calendarEventCategories.eventId, schema.calendarEvents.id),
          eq(schema.calendarEventCategories.userId, userId),
        ),
      )
      .leftJoin(
        schema.calendarCategories,
        eq(
          schema.calendarCategories.id,
          schema.calendarEventCategories.categoryId,
        ),
      )
      .leftJoin(
        schema.calendarReminders,
        and(
          eq(schema.calendarReminders.eventId, schema.calendarEvents.id),
          eq(schema.calendarReminders.userId, userId),
          isNull(schema.calendarReminders.cancelledAt),
        ),
      )
      .leftJoin(
        schema.projects,
        eq(schema.projects.id, schema.calendarEvents.projectId),
      )
      .where(and(...filters))
      .orderBy(schema.calendarEvents.startsAt);
    return rows.map(
      ({ event, category, projectName, projectOwnerId, reminderMinutes }) => ({
        ...event,
        endsAt:
          event.endsAt ?? new Date(event.startsAt.getTime() + 60 * 60_000),
        category,
        projectName,
        reminderMinutes,
        canEdit:
          event.visibility === 'personal'
            ? event.userId === userId
            : event.userId === userId || projectOwnerId === userId,
      }),
    );
  }

  async create(userId: string, dto: EventInput) {
    const values = this.validateEvent(dto);
    const visibility = dto.visibility ?? 'personal';
    const projectId = visibility === 'shared' ? dto.projectId?.trim() : null;
    if (visibility === 'shared' && !projectId)
      throw new BadRequestException(
        'Selecione um projeto para compartilhar o evento.',
      );
    if (visibility === 'personal' && dto.projectId)
      throw new BadRequestException(
        'Eventos pessoais não podem ter projeto associado.',
      );
    if (projectId) await this.assertProjectMember(userId, projectId);
    if (
      dto.reminderMinutes != null &&
      !reminderOffsets.includes(dto.reminderMinutes)
    ) {
      throw new BadRequestException('Escolha um intervalo de lembrete válido.');
    }
    if (dto.categoryId) await this.assertCategoryOwner(userId, dto.categoryId);

    const event = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(schema.calendarEvents)
        .values({
          id: crypto.randomUUID(),
          userId,
          ...values,
          visibility,
          projectId,
        })
        .returning();
      if (dto.categoryId)
        await tx
          .insert(schema.calendarEventCategories)
          .values({ eventId: created.id, userId, categoryId: dto.categoryId });
      if (dto.reminderMinutes != null)
        await tx.insert(schema.calendarReminders).values({
          id: crypto.randomUUID(),
          eventId: created.id,
          userId,
          minutesBefore: dto.reminderMinutes,
          scheduledAt: new Date(
            created.startsAt.getTime() - dto.reminderMinutes * 60_000,
          ),
        });
      return created;
    });
    if (projectId) await this.realtime.publishAgendaChanged(projectId);
    return event;
  }

  async update(userId: string, id: string, dto: Partial<EventInput>) {
    const event = await this.requireEvent(id);
    await this.assertCanManage(userId, event);
    const next = { ...event, ...dto };
    const values = this.validateEvent({
      title: next.title,
      description: next.description,
      startsAt:
        next.startsAt instanceof Date
          ? next.startsAt.toISOString()
          : String(next.startsAt),
      endsAt:
        next.endsAt instanceof Date
          ? next.endsAt.toISOString()
          : next.endsAt
            ? String(next.endsAt)
            : new Date(
                new Date(next.startsAt).getTime() + 60 * 60_000,
              ).toISOString(),
      allDay: next.allDay,
    });
    const visibility = dto.visibility ?? event.visibility;
    const projectId =
      visibility === 'shared' ? (dto.projectId ?? event.projectId) : null;
    if (visibility === 'shared' && !projectId)
      throw new BadRequestException(
        'Selecione um projeto para compartilhar o evento.',
      );
    if (projectId) await this.assertProjectMember(userId, projectId);
    if (
      dto.reminderMinutes !== undefined &&
      dto.reminderMinutes !== null &&
      !reminderOffsets.includes(dto.reminderMinutes)
    ) {
      throw new BadRequestException('Escolha um intervalo de lembrete válido.');
    }
    if (dto.categoryId) await this.assertCategoryOwner(userId, dto.categoryId);

    const updated = await this.db.transaction(async (tx) => {
      const [saved] = await tx
        .update(schema.calendarEvents)
        .set({ ...values, visibility, projectId, updatedAt: new Date() })
        .where(eq(schema.calendarEvents.id, id))
        .returning();
      if (dto.categoryId !== undefined) {
        await tx
          .delete(schema.calendarEventCategories)
          .where(
            and(
              eq(schema.calendarEventCategories.eventId, id),
              eq(schema.calendarEventCategories.userId, userId),
            ),
          );
        if (dto.categoryId)
          await tx
            .insert(schema.calendarEventCategories)
            .values({ eventId: id, userId, categoryId: dto.categoryId });
      }
      if (dto.reminderMinutes !== undefined) {
        await tx
          .delete(schema.calendarReminders)
          .where(
            and(
              eq(schema.calendarReminders.eventId, id),
              eq(schema.calendarReminders.userId, userId),
            ),
          );
        if (dto.reminderMinutes != null)
          await tx.insert(schema.calendarReminders).values({
            id: crypto.randomUUID(),
            eventId: id,
            userId,
            minutesBefore: dto.reminderMinutes,
            scheduledAt: new Date(
              saved.startsAt.getTime() - dto.reminderMinutes * 60_000,
            ),
          });
      }
      if (values.startsAt.getTime() !== event.startsAt.getTime()) {
        await tx
          .update(schema.calendarReminders)
          .set({
            scheduledAt: sql`${values.startsAt} - ${schema.calendarReminders.minutesBefore} * interval '1 minute'`,
          })
          .where(
            and(
              eq(schema.calendarReminders.eventId, id),
              isNull(schema.calendarReminders.deliveredAt),
              isNull(schema.calendarReminders.cancelledAt),
            ),
          );
      }
      return saved;
    });
    for (const affectedProjectId of new Set(
      [event.projectId, projectId].filter((value): value is string =>
        Boolean(value),
      ),
    )) {
      await this.realtime.publishAgendaChanged(affectedProjectId);
    }
    return updated;
  }

  async remove(userId: string, id: string) {
    const event = await this.requireEvent(id);
    await this.assertCanManage(userId, event);
    const [deleted] = await this.db
      .delete(schema.calendarEvents)
      .where(eq(schema.calendarEvents.id, id))
      .returning();
    if (!deleted) throw new NotFoundException('Evento não encontrado.');
    if (event.projectId)
      await this.realtime.publishAgendaChanged(event.projectId);
    return deleted;
  }

  async categories(userId: string) {
    return this.db
      .select()
      .from(schema.calendarCategories)
      .where(eq(schema.calendarCategories.userId, userId))
      .orderBy(schema.calendarCategories.name);
  }

  async projectsList(userId: string) {
    return this.db
      .select({ id: schema.projects.id, name: schema.projects.name })
      .from(schema.projects)
      .leftJoin(
        schema.projectMembers,
        eq(schema.projectMembers.projectId, schema.projects.id),
      )
      .where(
        and(
          isNull(schema.projects.deletedAt),
          isNull(schema.projects.archivedAt),
          or(
            eq(schema.projects.userId, userId),
            eq(schema.projectMembers.userId, userId),
          ),
        ),
      )
      .orderBy(schema.projects.name);
  }

  async processDueReminders() {
    const delivered = await this.db.transaction(async (tx) => {
      await tx.execute(sql`
        UPDATE calendar_reminders r
        SET cancelled_at = now()
        FROM calendar_events e
        WHERE r.event_id = e.id AND r.cancelled_at IS NULL AND r.delivered_at IS NULL
          AND e.visibility = 'shared'
          AND NOT EXISTS (
            SELECT 1 FROM projects p
            LEFT JOIN project_members pm ON pm.project_id = p.id
            WHERE p.id = e.project_id AND p.deleted_at IS NULL
              AND (p.user_id = r.user_id OR pm.user_id = r.user_id)
          )
      `);
      const result = await tx.execute(sql`
        WITH due AS (
          SELECT r.id
          FROM calendar_reminders r
          JOIN calendar_events e ON e.id = r.event_id
          WHERE r.scheduled_at <= now() AND r.delivered_at IS NULL AND r.cancelled_at IS NULL
            AND ((e.visibility = 'personal' AND e.user_id = r.user_id) OR (
              e.visibility = 'shared' AND EXISTS (
                SELECT 1 FROM projects p
                LEFT JOIN project_members pm ON pm.project_id = p.id
                WHERE p.id = e.project_id AND p.deleted_at IS NULL
                  AND (p.user_id = r.user_id OR pm.user_id = r.user_id)
              )
            ))
          ORDER BY r.scheduled_at
          LIMIT 100
          FOR UPDATE OF r SKIP LOCKED
        )
        UPDATE calendar_reminders r SET delivered_at = now()
        FROM due, calendar_events e
        WHERE r.id = due.id AND e.id = r.event_id
        RETURNING r.id AS reminder_id, r.user_id, e.id AS event_id, e.title, e.starts_at
      `);
      const rows =
        (
          result as unknown as {
            rows?: Array<{
              reminder_id: string;
              user_id: string;
              event_id: string;
              title: string;
              starts_at: Date;
            }>;
          }
        ).rows ?? [];
      if (rows.length) {
        await tx
          .insert(schema.notifications)
          .values(
            rows.map((row) => ({
              id: crypto.randomUUID(),
              userId: row.user_id,
              title: 'Lembrete da Agenda',
              message: `${row.title} começa agora.`,
              calendarEventId: row.event_id,
              calendarReminderId: row.reminder_id,
            })),
          )
          .onConflictDoNothing({
            target: schema.notifications.calendarReminderId,
          });
      }
      return rows;
    });
    await Promise.all(
      [...new Set(delivered.map((row) => row.user_id))].map((userId) =>
        this.realtime.publishNotificationChanged(userId),
      ),
    );
    return { processed: delivered.length };
  }

  async createCategory(userId: string, name: string, color: string) {
    const normalized = this.validateCategory(name, color);
    const existing = await this.db
      .select({ id: schema.calendarCategories.id })
      .from(schema.calendarCategories)
      .where(
        and(
          eq(schema.calendarCategories.userId, userId),
          sql`lower(${schema.calendarCategories.name}) = lower(${normalized.name})`,
        ),
      )
      .limit(1);
    if (existing.length)
      throw new BadRequestException('Você já tem uma categoria com esse nome.');
    const [category] = await this.db
      .insert(schema.calendarCategories)
      .values({ id: crypto.randomUUID(), userId, ...normalized })
      .returning();
    return category;
  }

  async updateCategory(
    userId: string,
    id: string,
    name: string,
    color: string,
  ) {
    const normalized = this.validateCategory(name, color);
    const existing = await this.db
      .select({ id: schema.calendarCategories.id })
      .from(schema.calendarCategories)
      .where(
        and(
          eq(schema.calendarCategories.userId, userId),
          sql`lower(${schema.calendarCategories.name}) = lower(${normalized.name})`,
          sql`${schema.calendarCategories.id} <> ${id}`,
        ),
      )
      .limit(1);
    if (existing.length)
      throw new BadRequestException('Você já tem uma categoria com esse nome.');
    const [category] = await this.db
      .update(schema.calendarCategories)
      .set({ ...normalized, updatedAt: new Date() })
      .where(
        and(
          eq(schema.calendarCategories.id, id),
          eq(schema.calendarCategories.userId, userId),
        ),
      )
      .returning();
    if (!category) throw new NotFoundException('Categoria não encontrada.');
    return category;
  }

  async removeCategory(userId: string, id: string) {
    const [category] = await this.db
      .delete(schema.calendarCategories)
      .where(
        and(
          eq(schema.calendarCategories.id, id),
          eq(schema.calendarCategories.userId, userId),
        ),
      )
      .returning();
    if (!category) throw new NotFoundException('Categoria não encontrada.');
    return category;
  }

  async setReminder(userId: string, id: string, minutesBefore: number | null) {
    const event = await this.requireEvent(id);
    await this.assertCanView(userId, event);
    if (minutesBefore !== null && !reminderOffsets.includes(minutesBefore)) {
      throw new BadRequestException('Choose a valid reminder offset.');
    }
    await this.db
      .delete(schema.calendarReminders)
      .where(
        and(
          eq(schema.calendarReminders.eventId, id),
          eq(schema.calendarReminders.userId, userId),
        ),
      );
    if (minutesBefore === null) return { reminder: null };
    if (!reminderOffsets.includes(minutesBefore))
      throw new BadRequestException('Escolha um intervalo de lembrete válido.');
    const [reminder] = await this.saveReminder(userId, event, minutesBefore);
    return { reminder };
  }

  async setCategory(userId: string, id: string, categoryId: string | null) {
    const event = await this.requireEvent(id);
    await this.assertCanView(userId, event);
    if (categoryId) await this.assertCategoryOwner(userId, categoryId);
    await this.db
      .delete(schema.calendarEventCategories)
      .where(
        and(
          eq(schema.calendarEventCategories.eventId, id),
          eq(schema.calendarEventCategories.userId, userId),
        ),
      );
    if (categoryId) await this.assignCategory(userId, id, categoryId);
    return { categoryId };
  }

  private validateEvent(dto: {
    title: string;
    description?: string | null;
    startsAt: string;
    endsAt: string;
    allDay?: boolean;
  }) {
    const title = dto.title?.trim();
    const startsAt = this.parseDate(dto.startsAt, 'início do evento');
    const endsAt = this.parseDate(dto.endsAt, 'término do evento');
    if (
      !title ||
      title.length > 160 ||
      !startsAt ||
      !endsAt ||
      endsAt <= startsAt
    ) {
      throw new BadRequestException(
        'Informe título e horários válidos; o término deve ser posterior ao início.',
      );
    }
    const description = dto.description?.trim() || null;
    if (description && description.length > 2000)
      throw new BadRequestException(
        'A descrição pode ter até 2000 caracteres.',
      );
    return {
      title,
      description,
      startsAt,
      endsAt,
      allDay: Boolean(dto.allDay),
    };
  }

  private validateCategory(name: string, color: string) {
    const normalizedName = name?.trim();
    if (
      !normalizedName ||
      normalizedName.length > 40 ||
      !/^#[0-9a-fA-F]{6}$/.test(color ?? '')
    ) {
      throw new BadRequestException(
        'Informe um nome de até 40 caracteres e uma cor hexadecimal válida.',
      );
    }
    return { name: normalizedName, color: color.toUpperCase() };
  }

  private parseDate(value: string | undefined, label: string) {
    if (value === undefined) return undefined;
    const date = new Date(value);
    if (!Number.isFinite(date.getTime()))
      throw new BadRequestException(`Informe ${label} em formato ISO 8601.`);
    return date;
  }

  private async requireEvent(id: string) {
    const event = await this.db.query.calendarEvents.findFirst({
      where: eq(schema.calendarEvents.id, id),
    });
    if (!event) throw new NotFoundException('Evento não encontrado.');
    return event;
  }

  private async isProjectMember(userId: string, projectId: string) {
    const rows = await this.db
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .leftJoin(
        schema.projectMembers,
        eq(schema.projectMembers.projectId, schema.projects.id),
      )
      .where(
        and(
          eq(schema.projects.id, projectId),
          isNull(schema.projects.deletedAt),
          or(
            eq(schema.projects.userId, userId),
            eq(schema.projectMembers.userId, userId),
          ),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  private async assertProjectMember(userId: string, projectId: string) {
    if (!(await this.isProjectMember(userId, projectId)))
      throw new ForbiddenException('Você não tem acesso a esse projeto.');
  }

  private async assertCanView(
    userId: string,
    event: typeof schema.calendarEvents.$inferSelect,
  ) {
    if (event.visibility === 'personal') {
      if (event.userId !== userId)
        throw new NotFoundException('Evento não encontrado.');
      return;
    }
    if (
      !event.projectId ||
      !(await this.isProjectMember(userId, event.projectId))
    )
      throw new NotFoundException('Evento não encontrado.');
  }

  private async assertCanManage(
    userId: string,
    event: typeof schema.calendarEvents.$inferSelect,
  ) {
    await this.assertCanView(userId, event);
    if (event.visibility === 'personal' && event.userId === userId) return;
    if (event.projectId) {
      const project = await this.db.query.projects.findFirst({
        where: eq(schema.projects.id, event.projectId),
        columns: { userId: true },
      });
      if (event.userId === userId || project?.userId === userId) return;
    }
    throw new ForbiddenException('Você não pode alterar este evento.');
  }

  private async assignCategory(
    userId: string,
    eventId: string,
    categoryId: string,
  ) {
    await this.assertCategoryOwner(userId, categoryId);
    await this.db
      .insert(schema.calendarEventCategories)
      .values({ eventId, userId, categoryId });
  }

  private async assertCategoryOwner(userId: string, categoryId: string) {
    const [category] = await this.db
      .select({ id: schema.calendarCategories.id })
      .from(schema.calendarCategories)
      .where(
        and(
          eq(schema.calendarCategories.id, categoryId),
          eq(schema.calendarCategories.userId, userId),
        ),
      )
      .limit(1);
    if (!category)
      throw new BadRequestException('Selecione uma categoria sua.');
  }

  private async saveReminder(
    userId: string,
    event: typeof schema.calendarEvents.$inferSelect,
    minutesBefore: number,
  ) {
    const reminder = {
      id: crypto.randomUUID(),
      eventId: event.id,
      userId,
      minutesBefore,
      scheduledAt: new Date(event.startsAt.getTime() - minutesBefore * 60_000),
    };
    return this.db
      .insert(schema.calendarReminders)
      .values(reminder)
      .returning();
  }
}
