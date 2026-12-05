import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../database/schema/index.js';
import { TasksService } from './tasks.service.js';

const planLimits: { plan: 'free' | 'premium'; limit: number }[] = [
  { plan: 'free', limit: 2000 },
  { plan: 'premium', limit: 10000 },
];

describe('TasksService task validation and activity tracking', () => {
  function createService(
    plan: 'free' | 'premium',
    access: { project?: boolean; task?: boolean; ownerId?: string } = {},
  ) {
    let transactionCalls = 0;
    let taskLookups = 0;
    let planLookups = 0;
    let updatedValues: Record<string, unknown> | undefined;
    const updatedAt = new Date('2026-01-01T00:00:00.000Z');
    const existingTask = {
      id: 'task',
      projectId: 'project',
      title: 'Task',
      description: 'Original description',
      position: 0,
      status: 'todo',
      priority: 'low',
      dueDate: null,
      completedAt: null,
      createdAt: updatedAt,
      updatedAt,
    };
    const activities: Record<string, unknown>[] = [];
    const assignments: Record<string, unknown>[] = [];
    const transaction = {
      select: () => ({
        from: (table: unknown) => ({
          where: () => ({
            for: () =>
              Promise.resolve(table === schema.tasks ? [existingTask] : []),
            then: (
              resolve: (value: unknown[]) => unknown,
              reject: (reason: unknown) => unknown,
            ) => Promise.resolve([]).then(resolve, reject),
          }),
        }),
      }),
      update: (table: unknown) => ({
        set: (values: Record<string, unknown>) => {
          if (table === schema.tasks) updatedValues = values;
          const query = {
            returning: () =>
              Promise.resolve(
                table === schema.tasks ? [{ ...existingTask, ...values }] : [],
              ),
            then: (
              resolve: (value: undefined) => unknown,
              reject: (reason: unknown) => unknown,
            ) => Promise.resolve(undefined).then(resolve, reject),
          };
          return { where: () => query };
        },
      }),
      insert: (table: unknown) => ({
        values: (values: unknown) => {
          if (table === schema.taskActivities) {
            activities.push(
              ...(Array.isArray(values)
                ? (values as Record<string, unknown>[])
                : [values as Record<string, unknown>]),
            );
            return Promise.resolve();
          }
          if (table === schema.taskAssignees) {
            assignments.push(values as Record<string, unknown>);
            return Promise.resolve();
          }
          return {
            returning: () =>
              Promise.resolve([
                {
                  ...(values as Record<string, unknown>),
                  createdAt: updatedAt,
                  updatedAt,
                },
              ]),
          };
        },
      }),
    };
    const database = {
      query: {
        projects: {
          findFirst: () =>
            Promise.resolve(
              access.project === false
                ? undefined
                : {
                    id: 'project',
                    userId: access.ownerId ?? 'user',
                    columns: [
                      { id: 'todo', name: 'A fazer' },
                      { id: 'in_progress', name: 'Em andamento' },
                    ],
                  },
            ),
        },
        tasks: {
          findFirst: () => {
            taskLookups += 1;
            return Promise.resolve(
              access.task === false ? undefined : existingTask,
            );
          },
        },
        taskActivities: {
          findMany: () => Promise.resolve(activities),
        },
        taskLabels: {
          findMany: () => Promise.resolve([]),
        },
        taskAssignees: {
          findMany: () => Promise.resolve([]),
        },
      },
      select: () => ({
        from: (table: unknown) => ({
          where: () => {
            if (table !== schema.user) return [];
            planLookups += 1;
            return Promise.resolve([{ plan }]);
          },
        }),
      }),
      update: () => ({
        set: (values: Record<string, unknown>) => {
          updatedValues = values;
          return {
            where: () => ({
              returning: () => Promise.resolve([{ id: 'task', ...values }]),
            }),
          };
        },
      }),
      transaction: async (
        callback: (transaction: unknown) => Promise<unknown>,
      ) => {
        transactionCalls += 1;
        return callback(transaction);
      },
    };

    return {
      service: new TasksService(
        database as unknown as NodePgDatabase<typeof schema>,
      ),
      transactionCalls: () => transactionCalls,
      taskLookups: () => taskLookups,
      planLookups: () => planLookups,
      updatedValues: () => updatedValues,
      activities: () => activities,
      assignments: () => assignments,
      updatedAt,
    };
  }

  it.each(planLimits)(
    'accepts $plan descriptions at the limit',
    async ({ plan, limit }) => {
      const { service, transactionCalls } = createService(plan);

      await service.create('user', 'project', {
        title: 'Task',
        description: 'x'.repeat(limit),
      });

      expect(transactionCalls()).toBe(1);
    },
  );

  it('persists completion without changing the task column', async () => {
    const { service, updatedValues } = createService('free');
    const completedAt = new Date('2026-02-01T10:00:00.000Z');

    await service.update('user', 'project', 'task', {
      completedAt: completedAt.toISOString(),
    });

    expect(updatedValues()).toMatchObject({ completedAt });
    expect(updatedValues()).not.toHaveProperty('status');
  });

  it('rejects stale task versions before overwriting another member changes', async () => {
    const { service, updatedValues } = createService('free');

    await expect(
      service.update('user', 'project', 'task', {
        priority: 'high',
        expectedUpdatedAt: '2025-12-31T23:59:00.000Z',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(updatedValues()).toBeUndefined();
  });

  it('rejects task assignees who are not project members or the owner', async () => {
    const { service } = createService('free');

    await expect(
      service.update('user', 'project', 'task', {
        assignedUserIds: ['outside-user'],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('lets a shared member create tasks using the project owner plan limit', async () => {
    const { service, transactionCalls, planLookups } = createService('free', {
      ownerId: 'owner',
    });

    await expect(
      service.create('member', 'project', {
        title: 'Shared task',
        description: 'x'.repeat(2001),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transactionCalls()).toBe(0);
    expect(planLookups()).toBe(1);
  });

  it('records task creation inside its transaction', async () => {
    const { service, activities, assignments, transactionCalls } =
      createService('free');

    await service.create('user', 'project', { title: 'Created task' });

    expect(transactionCalls()).toBe(1);
    expect(assignments()).toHaveLength(1);
    expect(assignments()[0]).toMatchObject({ userId: 'user' });
    expect(activities()).toHaveLength(1);
    expect(activities()[0]).toMatchObject({
      action: 'created',
      changes: [{ field: 'title', oldValue: null, newValue: 'Created task' }],
    });
  });

  it('archives and restores a task without changing its column or position', async () => {
    const { service, updatedValues } = createService('free');

    await service.setArchived('user', 'project', 'task', true);
    const archivedValues = updatedValues();
    expect(archivedValues?.archivedAt).toBeInstanceOf(Date);
    expect(archivedValues?.updatedAt).toBeInstanceOf(Date);
    expect(updatedValues()).not.toHaveProperty('status');
    expect(updatedValues()).not.toHaveProperty('position');

    await service.setArchived('user', 'project', 'task', false);
    expect(updatedValues()?.archivedAt).toBeNull();
    expect(updatedValues()?.updatedAt).toBeInstanceOf(Date);
  });

  it('archives active tasks from one project column and reports their IDs', async () => {
    const { service, transactionCalls, updatedValues } = createService('free');

    const result = await service.archiveColumnTasks('user', 'project', 'todo');

    expect(transactionCalls()).toBe(1);
    expect(result).toEqual({ count: 1, taskIds: ['task'] });
    expect(updatedValues()?.archivedAt).toBeInstanceOf(Date);
    expect(updatedValues()?.updatedAt).toBeInstanceOf(Date);
  });

  it('rejects bulk archiving without project access or for a missing column', async () => {
    const { service: inaccessibleService, transactionCalls } = createService(
      'free',
      {
        project: false,
      },
    );
    await expect(
      inaccessibleService.archiveColumnTasks('other-user', 'project', 'todo'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(transactionCalls()).toBe(0);

    const { service } = createService('free');
    await expect(
      service.archiveColumnTasks('user', 'project', 'other-column'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects task archiving without project access or a boolean state', async () => {
    const { service: inaccessibleService, updatedValues } = createService(
      'free',
      { project: false },
    );
    await expect(
      inaccessibleService.setArchived('other-user', 'project', 'task', true),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(updatedValues()).toBeUndefined();

    const { service } = createService('free');
    await expect(
      service.setArchived('user', 'project', 'task', 'true'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('lists activities only after checking task access', async () => {
    const { service, activities, taskLookups } = createService('free');
    await service.create('user', 'project', { title: 'Created task' });

    const results = await service.findActivities('user', 'project', 'task');

    expect(taskLookups()).toBe(1);
    expect(results).toHaveLength(1);
    expect(results[0]?.action).toBe('created');
    expect(typeof results[0]?.taskId).toBe('string');
    expect(activities()).toHaveLength(1);
  });

  it.each([
    { access: { project: false }, expectedTaskLookups: 0 },
    { access: { task: false }, expectedTaskLookups: 1 },
  ])(
    'rejects activity reads without task access',
    async ({ access, expectedTaskLookups }) => {
      const { service, taskLookups } = createService('free', access);

      await expect(
        service.findActivities('other-user', 'project', 'task'),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(taskLookups()).toBe(expectedTaskLookups);
    },
  );

  it.each(planLimits)(
    'rejects $plan descriptions over the limit',
    async ({ plan, limit }) => {
      const { service, transactionCalls } = createService(plan);

      await expect(
        service.create('user', 'project', {
          title: 'Task',
          description: 'x'.repeat(limit + 1),
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(transactionCalls()).toBe(0);
    },
  );

  it.each(planLimits)(
    'rejects over-limit $plan descriptions when updating',
    async ({ plan, limit }) => {
      const { service, taskLookups } = createService(plan);

      await expect(
        service.update('user', 'project', 'task', {
          description: 'x'.repeat(limit + 1),
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(taskLookups()).toBe(0);
    },
  );

  it('updates other task fields without resubmitting its existing description', async () => {
    const { service, planLookups, updatedValues, activities } =
      createService('free');

    await service.update('user', 'project', 'task', { title: 'Updated title' });

    expect(planLookups()).toBe(0);
    expect(updatedValues()).not.toHaveProperty('description');
    expect(updatedValues()).not.toHaveProperty('dueDate');
    expect(activities()).toHaveLength(1);
  });

  it('records only changed task fields and their before and after values', async () => {
    const { service, updatedAt, activities } = createService('free');

    await service.update('user', 'project', 'task', {
      title: 'Renamed task',
      description: 'Updated description',
      priority: 'high',
      status: 'in_progress',
      dueDate: '2026-03-10T00:00:00.000Z',
      expectedUpdatedAt: updatedAt.toISOString(),
    });

    expect(activities()).toHaveLength(1);
    expect(activities()[0]).toMatchObject({
      action: 'updated',
      changes: [
        { field: 'title', oldValue: 'Task', newValue: 'Renamed task' },
        {
          field: 'description',
          oldValue: 'Original description',
          newValue: 'Updated description',
        },
        { field: 'priority', oldValue: 'Baixa', newValue: 'Alta' },
        {
          field: 'dueDate',
          oldValue: null,
          newValue: '2026-03-10T00:00:00.000Z',
        },
        { field: 'status', oldValue: 'A fazer', newValue: 'Em andamento' },
      ],
    });
  });

  it('does not record an activity when updated values are unchanged', async () => {
    const { service, updatedAt, activities } = createService('free');

    await service.update('user', 'project', 'task', {
      title: 'Task',
      description: 'Original description',
      priority: 'low',
      status: 'todo',
      dueDate: null,
      expectedUpdatedAt: updatedAt.toISOString(),
    });

    expect(activities()).toHaveLength(0);
  });

  it('requires the current task version when updating its description', async () => {
    const { service } = createService('free');

    await expect(
      service.update('user', 'project', 'task', { description: 'Updated' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects description updates based on an outdated task version', async () => {
    const { service } = createService('free');

    await expect(
      service.update('user', 'project', 'task', {
        description: 'Updated',
        expectedUpdatedAt: '2025-12-31T23:59:59.000Z',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('accepts a description update based on the current task version', async () => {
    const { service, updatedAt, updatedValues } = createService('free');

    await service.update('user', 'project', 'task', {
      description: 'Updated',
      expectedUpdatedAt: updatedAt.toISOString(),
    });

    expect(updatedValues()).toMatchObject({ description: 'Updated' });
    expect(updatedValues()).not.toHaveProperty('expectedUpdatedAt');
  });
});
