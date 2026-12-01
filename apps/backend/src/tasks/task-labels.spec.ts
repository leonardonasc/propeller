import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../database/schema/index.js';
import { attachTaskLabels } from './task-labels.js';

describe('attachTaskLabels', () => {
  it('hydrates labels for each task while preserving task order', async () => {
    const rows = [
      {
        taskId: 'task-2',
        id: 'label-2',
        projectId: 'project',
        name: 'Zebra',
        color: '#222222',
      },
      {
        taskId: 'task-1',
        id: 'label-1',
        projectId: 'project',
        name: 'Alfa',
        color: '#111111',
      },
      {
        taskId: 'task-1',
        id: 'label-3',
        projectId: 'project',
        name: 'Beta',
        color: '#333333',
      },
    ];
    const database = {
      select: () => ({
        from: () => ({
          innerJoin: () => ({
            where: () => ({
              orderBy: () => Promise.resolve(rows),
            }),
          }),
        }),
      }),
    } as unknown as NodePgDatabase<typeof schema>;

    const tasks = await attachTaskLabels(database, [
      { id: 'task-1', position: 0 },
      { id: 'task-2', position: 1 },
      { id: 'task-3', position: 2 },
    ]);

    expect(tasks).toEqual([
      {
        id: 'task-1',
        position: 0,
        labels: [
          {
            id: 'label-1',
            projectId: 'project',
            name: 'Alfa',
            color: '#111111',
          },
          {
            id: 'label-3',
            projectId: 'project',
            name: 'Beta',
            color: '#333333',
          },
        ],
      },
      {
        id: 'task-2',
        position: 1,
        labels: [
          {
            id: 'label-2',
            projectId: 'project',
            name: 'Zebra',
            color: '#222222',
          },
        ],
      },
      { id: 'task-3', position: 2, labels: [] },
    ]);
  });

  it('returns empty label arrays without querying for an empty task list', async () => {
    let queryCount = 0;
    const database = {
      select: () => {
        queryCount += 1;
        return {};
      },
    } as unknown as NodePgDatabase<typeof schema>;

    await expect(attachTaskLabels(database, [])).resolves.toEqual([]);
    expect(queryCount).toBe(0);
  });
});
