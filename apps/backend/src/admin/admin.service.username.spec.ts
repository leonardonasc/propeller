import { BadRequestException, ConflictException } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../database/schema/index.js';
import { AdminService } from './admin.service.js';

class UsernameUniqueViolation extends Error {
  readonly code = '23505';
  readonly constraint = 'user_username_unique';
}

describe('AdminService username updates', () => {
  function createService({
    duplicate = false,
    updateError,
  }: { duplicate?: boolean; updateError?: unknown } = {}) {
    let selectCount = 0;
    let updates: Record<string, unknown> | undefined;
    const database = {
      select: () => ({
        from: () => ({
          where: () => {
            selectCount += 1;
            if (selectCount === 1) return Promise.resolve([{ id: 'user' }]);
            return {
              limit: () => Promise.resolve(duplicate ? [{ id: 'other' }] : []),
            };
          },
        }),
      }),
      update: () => ({
        set: (values: Record<string, unknown>) => {
          updates = values;
          return {
            where: () => ({
              returning: () =>
                updateError
                  ? Promise.reject(
                      updateError instanceof Error
                        ? updateError
                        : new Error('Database error'),
                    )
                  : Promise.resolve([{ username: values.username }]),
            }),
          };
        },
      }),
    };

    return {
      service: new AdminService(
        database as unknown as NodePgDatabase<typeof schema>,
      ),
      updates: () => updates,
      selectCount: () => selectCount,
    };
  }

  it('normalizes the username and updates no unrelated user fields', async () => {
    const { service, updates } = createService();

    await expect(
      service.updateUsername('user', ' @MiXeD_Name '),
    ).resolves.toEqual({ username: 'mixed_name' });
    expect(updates()?.username).toBe('mixed_name');
    expect(updates()?.updatedAt).toBeInstanceOf(Date);
    expect(Object.keys(updates() ?? {}).sort()).toEqual([
      'updatedAt',
      'username',
    ]);
  });

  it('rejects invalid usernames before querying the database', async () => {
    const { service, selectCount } = createService();

    await expect(
      service.updateUsername('user', 'bad-name'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(selectCount()).toBe(0);
  });

  it('rejects a missing username without crashing', async () => {
    const { service, selectCount } = createService();

    await expect(
      service.updateUsername('user', undefined),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(selectCount()).toBe(0);
  });

  it('rejects a username already owned by another user', async () => {
    const { service } = createService({ duplicate: true });

    await expect(
      service.updateUsername('user', 'existing'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('converts a concurrent unique-index violation into a conflict response', async () => {
    const { service } = createService({
      updateError: new UsernameUniqueViolation('duplicate username'),
    });

    await expect(
      service.updateUsername('user', 'new_name'),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('AdminService project column options', () => {
  it('does not allow disabling the last enabled option of a kind', async () => {
    let updateCalled = false;
    const option = {
      id: 'icon-only',
      kind: 'icon',
      label: 'Lista',
      value: 'list',
      enabled: true,
      position: 0,
    };
    const transaction = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([{ kind: 'icon' }]),
            orderBy: () => ({ for: () => Promise.resolve([option]) }),
          }),
        }),
      }),
      update: () => {
        updateCalled = true;
        throw new Error('Update should not occur.');
      },
    };
    const database = {
      transaction: (callback: (tx: unknown) => Promise<unknown>) =>
        callback(transaction),
    };
    const service = new AdminService(
      database as unknown as NodePgDatabase<typeof schema>,
    );

    await expect(
      service.updateProjectColumnOption('icon-only', false),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(updateCalled).toBe(false);
  });
});
