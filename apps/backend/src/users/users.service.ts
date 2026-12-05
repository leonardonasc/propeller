import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, ne } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE_CONNECTION } from '../database/database-connection.js';
import * as schema from '../database/schema/index.js';
import {
  isUsernameUniqueViolation,
  isValidUsername,
  normalizeUsername,
} from './username.js';

@Injectable()
export class UsersService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async checkUsername(id: string, rawUsername: string) {
    const username = normalizeUsername(rawUsername);
    if (!isValidUsername(username)) return { available: false, valid: false };
    const [existing] = await this.db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(and(eq(schema.user.username, username), ne(schema.user.id, id)))
      .limit(1);
    return { available: !existing, valid: true };
  }

  async updateProfile(id: string, name: string, rawUsername: string) {
    const username = normalizeUsername(rawUsername);
    if (!name?.trim() || name.trim().length > 80)
      throw new BadRequestException('Informe um nome de ate 80 caracteres.');
    if (!isValidUsername(username))
      throw new BadRequestException(
        'O @ deve ter 3 a 20 caracteres: letras minusculas, numeros ou _.',
      );
    const [existing] = await this.db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(and(eq(schema.user.username, username), ne(schema.user.id, id)))
      .limit(1);
    if (existing) throw new ConflictException('Este @ ja esta em uso.');
    let updated: { name: string; username: string } | undefined;
    try {
      [updated] = await this.db
        .update(schema.user)
        .set({ name: name.trim(), username, updatedAt: new Date() })
        .where(eq(schema.user.id, id))
        .returning({ name: schema.user.name, username: schema.user.username });
    } catch (error) {
      if (isUsernameUniqueViolation(error))
        throw new ConflictException('Este @ ja esta em uso.');
      throw error;
    }
    if (!updated) throw new NotFoundException('Usuario nao encontrado');
    return updated;
  }

  async updateAvatar(id: string, rawUrl: string) {
    const url = rawUrl.trim();
    let image: string | null = null;
    if (url) {
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(url);
      } catch {
        throw new BadRequestException('Informe uma URL HTTPS válida.');
      }
      if (
        parsedUrl.protocol !== 'https:' ||
        parsedUrl.username ||
        parsedUrl.password
      ) {
        throw new BadRequestException('A foto deve usar uma URL HTTPS válida.');
      }
      image = parsedUrl.toString();
    }

    const [updated] = await this.db
      .update(schema.user)
      .set({ image, updatedAt: new Date() })
      .where(eq(schema.user.id, id))
      .returning({ image: schema.user.image });
    if (!updated) throw new NotFoundException('Usuário não encontrado');
    return updated;
  }

  async getMe(id: string) {
    const [user] = await this.db
      .select({
        id: schema.user.id,
        name: schema.user.name,
        username: schema.user.username,
        email: schema.user.email,
        emailVerified: schema.user.emailVerified,
        role: schema.user.role,
        plan: schema.user.plan,
        isBanned: schema.user.isBanned,
        bannedUntil: schema.user.bannedUntil,
        image: schema.user.image,
        createdAt: schema.user.createdAt,
        deletedAt: schema.user.deletedAt,
      })
      .from(schema.user)
      .where(eq(schema.user.id, id));
    if (!user) throw new NotFoundException('Usuário não encontrado');
    const { deletedAt, ...profile } = user;
    return { ...profile, isDeactivated: Boolean(deletedAt) };
  }
}
