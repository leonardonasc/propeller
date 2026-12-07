import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../database/schema/index.js';
import { AdminService } from './admin.service.js';

describe('AdminService project column colors', () => {
  function createService(option: Record<string, unknown> | null) {
    let updateCalled = false;
    const transaction = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve(option ? [option] : []),
            orderBy: () => ({
              for: () => Promise.resolve(option ? [option] : []),
            }),
          }),
        }),
      }),
      update: () => {
        updateCalled = true;
        return {
          set: () => ({
            where: () => ({ returning: () => Promise.resolve([option]) }),
          }),
        };
      },
    };
    const database = {
      transaction: (callback: (tx: unknown) => Promise<unknown>) =>
        callback(transaction),
    };
    return {
      service: new AdminService(
        database as unknown as NodePgDatabase<typeof schema>,
      ),
      wasUpdated: () => updateCalled,
    };
  }

  it('rejects icon rows from the color configuration endpoint', async () => {
    const { service, wasUpdated } = createService(null);

    await expect(
      service.updateProjectColumnColor('icon-list', false),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(wasUpdated()).toBe(false);
  });

  it('keeps at least one enabled color', async () => {
    const { service, wasUpdated } = createService({
      id: 'color-blue',
      kind: 'color',
      enabled: true,
    });

    await expect(
      service.updateProjectColumnColor('color-blue', false),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(wasUpdated()).toBe(false);
  });
});
