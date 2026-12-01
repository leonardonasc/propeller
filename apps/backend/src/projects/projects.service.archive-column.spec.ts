import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../database/schema/index.js';
import { ProjectsService } from './projects.service.js';

describe('ProjectsService.setColumnArchived', () => {
  const projectColumns: schema.ProjectColumn[] = [
    { id: 'todo', name: 'A fazer', position: 0, isCustom: false },
    { id: 'custom', name: 'Revisão', position: 1, isCustom: true },
    { id: 'completed', name: 'Concluído', position: 2, isCustom: false },
  ];

  function createService(projectOwned = true) {
    let savedColumns: schema.ProjectColumn[] | undefined;
    const transaction = {
      select: () => ({
        from: () => ({
          where: () => ({
            for: () =>
              Promise.resolve(
                projectOwned
                  ? [{ id: 'project', columns: projectColumns }]
                  : [],
              ),
          }),
        }),
      }),
      update: () => ({
        set: (values: { columns: schema.ProjectColumn[] }) => {
          savedColumns = values.columns;
          return { where: () => Promise.resolve([]) };
        },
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
      savedColumns: () => savedColumns,
    };
  }

  it('archives and restores only a custom column while preserving its identity', async () => {
    const { service, savedColumns } = createService();

    const archived = await service.setColumnArchived(
      'owner',
      'project',
      'custom',
      true,
    );
    expect(archived).toMatchObject(projectColumns[1]);
    expect(typeof archived.archivedAt).toBe('string');
    expect(savedColumns()?.find((column) => column.id === 'custom')).toEqual(
      archived,
    );

    const restored = await service.setColumnArchived(
      'owner',
      'project',
      'custom',
      false,
    );
    expect(restored).toEqual({ ...projectColumns[1], archivedAt: null });
  });

  it('rejects built-in columns, invalid states, and projects owned by someone else', async () => {
    const { service } = createService();
    await expect(
      service.setColumnArchived('owner', 'project', 'todo', true),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.setColumnArchived('owner', 'project', 'custom', 'true'),
    ).rejects.toBeInstanceOf(BadRequestException);

    const { service: otherOwnerService } = createService(false);
    await expect(
      otherOwnerService.setColumnArchived(
        'other-user',
        'project',
        'custom',
        true,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
