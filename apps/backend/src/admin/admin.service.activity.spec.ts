import { GUARDS_METADATA } from '@nestjs/common/constants';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../database/schema/index.js';
import { AdminGuard } from '../auth/guards/admin.guard.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

describe('Admin user activity', () => {
  function createService({
    taskAt,
    commentAt,
    calendarAt,
  }: {
    taskAt?: Date;
    commentAt?: Date;
    calendarAt?: Date;
  }) {
    const activityResults = [
      taskAt ? [{ at: taskAt, action: 'updated' }] : [],
      commentAt ? [{ at: commentAt }] : [],
      calendarAt ? [{ at: calendarAt }] : [],
    ];
    let queryIndex = 0;
    let selectIndex = 0;
    const database = {
      select: () => {
        const current = selectIndex++;
        return {
          from: () => ({
            where: () =>
              current === 0
                ? Promise.resolve([
                    {
                      id: 'user',
                      name: 'A',
                      username: 'a',
                      email: 'a@example.com',
                      role: 'user',
                      plan: 'free',
                      image: null,
                      isBanned: false,
                      bannedUntil: null,
                      deletedAt: null,
                      createdAt: new Date('2026-01-01'),
                    },
                  ])
                : {
                    orderBy: () => ({
                      limit: () =>
                        Promise.resolve(activityResults[queryIndex++] ?? []),
                    }),
                  },
          }),
        };
      },
      query: { projects: { findMany: () => Promise.resolve([]) } },
    };
    return new AdminService(
      database as unknown as NodePgDatabase<typeof schema>,
    );
  }

  it('returns the chronologically newest activity from supported records', async () => {
    const service = createService({
      taskAt: new Date('2026-12-10T10:00:00Z'),
      commentAt: new Date('2026-12-12T10:00:00Z'),
      calendarAt: new Date('2026-12-11T10:00:00Z'),
    });
    await expect(service.getUser('user')).resolves.toMatchObject({
      lastActivity: {
        at: new Date('2026-12-12T10:00:00Z'),
        action: 'comentou em uma tarefa',
      },
    });
  });

  it('reports no activity when no reliable activity rows exist', async () => {
    const service = createService({});
    await expect(service.getUser('user')).resolves.toMatchObject({
      lastActivity: null,
    });
  });

  it('keeps user detail access behind the admin guard', () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      AdminController,
    ) as unknown[];
    expect(guards).toContain(AdminGuard);
  });
});
