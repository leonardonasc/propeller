import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../database/database-connection.js';
import * as schema from '../database/schema/index.js';

import { CreateChangelogDto } from './dto/create-changelog.dto.js';
import { UpdateChangelogDto } from './dto/update-changelog.dto.js';

@Injectable()
export class ChangelogService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  findAll() {
    return this.db.query.changelog.findMany({
      orderBy: (entry, { desc }) => [desc(entry.createdAt), desc(entry.id)],
    });
  }

  async create(dto: CreateChangelogDto) {
    const [entry] = await this.db
      .insert(schema.changelog)
      .values({
        id: crypto.randomUUID(),
        title: dto.title.trim(),
        content: dto.content.trim(),
      })
      .returning();

    return entry;
  }

  async update(id: string, dto: UpdateChangelogDto) {
    const [entry] = await this.db
      .update(schema.changelog)
      .set({
        ...dto,
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.content !== undefined ? { content: dto.content.trim() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.changelog.id, id))
      .returning();

    if (!entry) {
      throw new NotFoundException('Publicação do changelog não encontrada.');
    }

    return entry;
  }

  async remove(id: string) {
    const [entry] = await this.db
      .delete(schema.changelog)
      .where(eq(schema.changelog.id, id))
      .returning();

    if (!entry) {
      throw new NotFoundException('Publicação do changelog não encontrada.');
    }

    return entry;
  }
}
