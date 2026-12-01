import { ConflictException, NotFoundException } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../database/schema/index.js';
import { ProjectsService } from './projects.service.js';

describe('ProjectsService project labels', () => {
  function createService({
    projectOwned = true,
    duplicate = false,
  }: { projectOwned?: boolean; duplicate?: boolean } = {}) {
    const now = new Date('2026-01-01T00:00:00.000Z');
    let insertedLabel: Record<string, unknown> | undefined;
    const transaction = {
      select: () => ({
        from: (table: unknown) => ({
          where: () =>
            table === schema.projects
              ? {
                  for: () => (projectOwned ? [{ id: 'project' }] : []),
                }
              : Promise.resolve(duplicate ? [{ id: 'existing' }] : []),
        }),
      }),
      insert: () => ({
        values: (values: Record<string, unknown>) => ({
          returning: () => {
            const label = { ...values, createdAt: now, updatedAt: now };
            insertedLabel = label;
            return Promise.resolve([label]);
          },
        }),
      }),
    };
    const database = {
      transaction: (callback: (tx: unknown) => Promise<unknown>) =>
        callback(transaction),
    };

    return {
      service: new ProjectsService(
        database as unknown as NodePgDatabase<typeof schema>,
      ),
      insertedLabel: () => insertedLabel,
    };
  }

  it('trims names, normalizes duplicates, and canonicalizes hex colors', async () => {
    const { service, insertedLabel } = createService();

    const label = await service.createLabel('user', 'project', {
      name: '  Planejamento   Q3 ',
      color: '#a1b2c3',
    });

    expect(label).toMatchObject({
      name: 'Planejamento Q3',
      normalizedName: 'planejamento q3',
      color: '#A1B2C3',
    });
    expect(insertedLabel()).toEqual(label);
  });

  it('rejects duplicate names after case and whitespace normalization', async () => {
    const { service } = createService({ duplicate: true });

    await expect(
      service.createLabel('user', 'project', {
        name: '  Planejamento   Q3 ',
        color: '#A1B2C3',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects labels for projects the user does not own', async () => {
    const { service } = createService({ projectOwned: false });

    await expect(
      service.createLabel('user', 'other-project', {
        name: 'Planejamento',
        color: '#A1B2C3',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it.each([
    { name: '   ', color: '#A1B2C3' },
    { name: 'Planejamento', color: 'blue' },
  ])('rejects invalid label input', async (input) => {
    const { service } = createService();

    await expect(
      service.createLabel('user', 'project', input),
    ).rejects.toThrow();
  });
});
