import {
  BadRequestException,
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
  ];
  const task = { id: 'task-1', position: 2 };

  function createService({
    projectOwned = true,
    columns = projectColumns,
    sourceTasks = [],
    destinationTasks = [],
    failTaskUpdate = false,
    transactionError,
  }: {
    projectOwned?: boolean;
    columns?: schema.ProjectColumn[];
    sourceTasks?: (typeof task)[];
    destinationTasks?: { position: number }[];
    failTaskUpdate?: boolean;
    transactionError?: Error & { code?: string };
  } = {}) {
    let savedColumns: schema.ProjectColumn[] | undefined;
    const taskUpdates: Record<string, unknown>[] = [];
    const transactionOptions: unknown[] = [];
    let taskSelectCount = 0;

    const tx = {
      select: () => {
        let selectedTable: unknown;
        const builder = {
          from: (table: unknown) => {
            selectedTable = table;
            return builder;
          },
          where: () => builder,
          orderBy: () => builder,
          for: () => {
            if (selectedTable === schema.projects) {
              return Promise.resolve(
                projectOwned ? [{ id: 'project', columns }] : [],
              );
            }
            taskSelectCount += 1;
            return Promise.resolve(
              taskSelectCount === 1 ? sourceTasks : destinationTasks,
            );
          },
        };
        return builder;
      },
      update: (table: unknown) => ({
        set: (values: Record<string, unknown>) => {
          if (table === schema.projects)
            savedColumns = values.columns as schema.ProjectColumn[];
          else taskUpdates.push(values);
          return {
            where: () => {
              const query = {
                returning: () => {
                  if (failTaskUpdate && table === schema.tasks) {
                    return Promise.reject(new Error('write failed'));
                  }
                  return Promise.resolve(
                    sourceTasks.map((item) => ({
                      ...item,
                      status: 'custom',
                      archivedAt: new Date(),
                      updatedAt: new Date(),
                    })),
                  );
                },
                then: (
                  resolve: (value: unknown[]) => unknown,
                  reject: (reason: unknown) => unknown,
                ) => {
                  if (failTaskUpdate && table === schema.tasks) {
                    return Promise.reject(new Error('write failed')).then(
                      resolve,
                      reject,
                    );
                  }
                  return Promise.resolve([]).then(resolve, reject);
                },
              };
              return query;
            },
          };
        },
      }),
    };
    const database = {
      transaction: async (
        callback: (transaction: typeof tx) => Promise<unknown>,
        options?: unknown,
      ) => {
        transactionOptions.push(options);
        if (transactionError) throw transactionError;
        return callback(tx);
      },
    };

    return {
      service: new ProjectsService(
        database as unknown as NodePgDatabase<typeof schema>,
      ),
      savedColumns: () => savedColumns,
      taskUpdates,
      transactionOptions,
    };
  }

  it('deletes an empty custom column and normalizes remaining positions', async () => {
    const { service, savedColumns, transactionOptions } = createService();

    const result = await service.deleteColumn('owner', 'project', 'custom');

    expect(result.columns).toEqual([{ ...projectColumns[0], position: 0 }]);
    expect(savedColumns()).toEqual(result.columns);
    expect(transactionOptions).toEqual([{ isolationLevel: 'serializable' }]);
  });

  it('moves active tasks to an active destination and keeps their order', async () => {
    const tasks = [task, { id: 'task-2', position: 5 }];
    const { service, taskUpdates } = createService({
      sourceTasks: tasks,
      destinationTasks: [{ position: 3 }],
    });

    const result = await service.deleteColumn('owner', 'project', 'custom', {
      strategy: 'move',
      targetColumnId: 'todo',
      expectedTaskCount: 2,
    });

    expect(result.affectedTaskCount).toBe(2);
    expect(
      result.taskChanges.map(({ status, position }) => ({ status, position })),
    ).toEqual([
      { status: 'todo', position: 4 },
      { status: 'todo', position: 5 },
    ]);
    expect(taskUpdates).toHaveLength(2);
    expect(taskUpdates[0]).toMatchObject({ status: 'todo', position: 4 });
    expect(taskUpdates[0]).not.toHaveProperty('completedAt');
  });

  it('archives active tasks without deleting their records', async () => {
    const { service, taskUpdates } = createService({ sourceTasks: [task] });

    const result = await service.deleteColumn('owner', 'project', 'custom', {
      strategy: 'archive',
      expectedTaskCount: 1,
    });

    expect(result.affectedTaskCount).toBe(1);
    expect(taskUpdates[0]).toHaveProperty('archivedAt');
    expect(taskUpdates[0]).not.toHaveProperty('completedAt');
    expect(result.taskChanges[0]).toMatchObject({
      id: task.id,
      status: 'custom',
    });
  });

  it('requires an explicit strategy when active tasks remain', async () => {
    const { service, savedColumns } = createService({ sourceTasks: [task] });

    await expect(
      service.deleteColumn('owner', 'project', 'custom'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(savedColumns()).toBeUndefined();
  });

  it('rejects a stale task count and a destination outside this project', async () => {
    const stale = createService({ sourceTasks: [task] });
    await expect(
      stale.service.deleteColumn('owner', 'project', 'custom', {
        strategy: 'archive',
        expectedTaskCount: 0,
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    const invalidDestination = createService({ sourceTasks: [task] });
    await expect(
      invalidDestination.service.deleteColumn('owner', 'project', 'custom', {
        strategy: 'move',
        targetColumnId: 'foreign-project-column',
        expectedTaskCount: 1,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not delete the last active column', async () => {
    const onlyColumn: schema.ProjectColumn[] = [
      { id: 'custom', name: 'Revisão', position: 0, isCustom: true },
    ];
    const { service, savedColumns } = createService({ columns: onlyColumn });

    await expect(
      service.deleteColumn('owner', 'project', 'custom'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(savedColumns()).toBeUndefined();
  });

  it('rolls back the column deletion if moving tasks fails', async () => {
    const { service, savedColumns } = createService({
      sourceTasks: [task],
      failTaskUpdate: true,
    });

    await expect(
      service.deleteColumn('owner', 'project', 'custom', {
        strategy: 'move',
        targetColumnId: 'todo',
        expectedTaskCount: 1,
      }),
    ).rejects.toThrow('write failed');
    expect(savedColumns()).toBeUndefined();
  });

  it('reports a serialization conflict when concurrent writes race with deletion', async () => {
    const serializationError = Object.assign(
      new Error('serialization failure'),
      {
        code: '40001',
      },
    );
    const { service } = createService({ transactionError: serializationError });

    await expect(
      service.deleteColumn('owner', 'project', 'custom'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('does not allow deleting built-in columns or another user’s project column', async () => {
    const service = createService().service;
    await expect(
      service.deleteColumn('owner', 'project', 'todo'),
    ).rejects.toBeInstanceOf(NotFoundException);

    const otherOwner = createService({ projectOwned: false }).service;
    await expect(
      otherOwner.deleteColumn('other-user', 'project', 'custom'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
