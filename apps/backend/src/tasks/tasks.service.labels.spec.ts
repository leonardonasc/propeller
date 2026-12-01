import { NotFoundException } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../database/schema/index.js';
import { TasksService } from './tasks.service.js';

describe('TasksService task labels', () => {
  function createService({ labelAvailable = true } = {}) {
    const assignments = new Set<string>();
    let insertAttempts = 0;
    const transaction = {
      select: () => ({
        from: (table: unknown) => ({
          where: () => ({
            for: () => {
              if (table === schema.tasks) return [{ id: 'task' }];
              return labelAvailable ? [{ id: 'label' }] : [];
            },
          }),
        }),
      }),
      insert: () => ({
        values: ({ taskId, labelId }: { taskId: string; labelId: string }) => ({
          onConflictDoNothing: () => {
            insertAttempts += 1;
            assignments.add(`${taskId}:${labelId}`);
            return Promise.resolve();
          },
        }),
      }),
    };
    const database = {
      query: {
        projects: {
          findFirst: () => Promise.resolve({ id: 'project' }),
        },
        tasks: {
          findFirst: () =>
            Promise.resolve({ id: 'task', projectId: 'project' }),
        },
        taskLabels: {
          findMany: () =>
            Promise.resolve(
              assignments.has('task:label')
                ? [
                    {
                      label: {
                        id: 'label',
                        projectId: 'project',
                        name: 'Revisão',
                        color: '#336699',
                      },
                    },
                  ]
                : [],
            ),
        },
      },
      select: () => ({
        from: () => ({
          where: () => [],
        }),
      }),
      transaction: (callback: (tx: unknown) => Promise<unknown>) =>
        callback(transaction),
    };

    return {
      service: new TasksService(
        database as unknown as NodePgDatabase<typeof schema>,
      ),
      assignmentCount: () => assignments.size,
      insertAttempts: () => insertAttempts,
    };
  }

  it('keeps task-label assignment unique when the same label is added repeatedly', async () => {
    const { service, assignmentCount, insertAttempts } = createService();

    await service.addLabel('user', 'project', 'task', 'label');
    const labels = await service.addLabel('user', 'project', 'task', 'label');

    expect(insertAttempts()).toBe(2);
    expect(assignmentCount()).toBe(1);
    expect(labels).toEqual([
      {
        id: 'label',
        projectId: 'project',
        name: 'Revisão',
        color: '#336699',
      },
    ]);
  });

  it('rejects associating a label from another project', async () => {
    const { service, assignmentCount } = createService({
      labelAvailable: false,
    });

    await expect(
      service.addLabel('user', 'project', 'task', 'foreign-label'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(assignmentCount()).toBe(0);
  });
});
