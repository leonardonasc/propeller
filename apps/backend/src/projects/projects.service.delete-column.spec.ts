import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../database/schema/index.js';
import { ProjectsService } from './projects.service.js';

describe('ProjectsService.deleteColumn', () => {
  const projectColumns: schema.ProjectColumn[] = [
    { id: 'todo', name: 'A fazer', position: 0, isCustom: false },
    { id: 'custom', name: 'Revisão', position: 1, isCustom: true },
    { id: 'completed', name: 'Concluído', position: 2, isCustom: false },
  ];

  function createService({
    projectOwned = true,
    taskExists = false,
  }: { projectOwned?: boolean; taskExists?: boolean } = {}) {
    let savedColumns: schema.ProjectColumn[] | undefined;
    const transaction = {
      select: () => {
        let selectedTable: unknown;
        return {
          from: (table: unknown) => {
            selectedTable = table;
            return {
              where: () => ({
                for: () =>
                  Promise.resolve(
                    selectedTable === schema.projects && projectOwned
                      ? [{ id: 'project', columns: projectColumns }]
                      : [],
                  ),
                limit: () =>
                  Promise.resolve(taskExists ? [{ id: 'task' }] : []),
              }),
            };
          },
        };
      },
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

  it('deletes an empty custom column and normalizes remaining positions', async () => {
    const { service, savedColumns } = createService();

    const columns = await service.deleteColumn('owner', 'project', 'custom');

    expect(columns).toEqual([
      { ...projectColumns[0], position: 0 },
      { ...projectColumns[2], position: 1 },
    ]);
    expect(savedColumns()).toEqual(columns);
  });

  it('preserves the column when it still contains tasks', async () => {
    const { service, savedColumns } = createService({ taskExists: true });

    await expect(
      service.deleteColumn('owner', 'project', 'custom'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(savedColumns()).toBeUndefined();
  });

  it('does not allow deleting built-in columns', async () => {
    const { service } = createService();

    await expect(
      service.deleteColumn('owner', 'project', 'todo'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('does not allow deleting columns from another user’s project', async () => {
    const { service } = createService({ projectOwned: false });

    await expect(
      service.deleteColumn('other-user', 'project', 'custom'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
