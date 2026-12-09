import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../database/schema/index.js';
import { ProjectsService } from './projects.service.js';

describe('ProjectsService dashboard project hydration', () => {
  it('returns task assignees and batches labels for active projects', async () => {
    const task = {
      id: 'task-1',
      projectId: 'project-1',
      completedAt: null,
      archivedAt: null,
      assignees: [{ user: { id: 'member-1', name: 'Member', image: null } }],
    };
    let projectQuery: unknown;
    let labelsQueryCount = 0;
    const db = {
      query: {
        projects: {
          findMany: (query: unknown) => {
            projectQuery = query;
            return Promise.resolve([
              {
                id: 'project-1',
                userId: 'owner-1',
                tasks: [task],
                user: { plan: 'premium' },
              },
            ]);
          },
        },
      },
      select: () => ({
        from: (table: unknown) => {
          if (table === schema.projectMembers) return { where: () => ({}) };
          if (table !== schema.taskLabels)
            throw new Error('Unexpected dashboard query');
          labelsQueryCount += 1;
          return {
            innerJoin: () => ({
              where: () => ({
                orderBy: () =>
                  Promise.resolve([
                    {
                      taskId: 'task-1',
                      id: 'label-1',
                      projectId: 'project-1',
                      name: 'Design',
                      color: '#315eff',
                      textColor: '#ffffff',
                    },
                  ]),
              }),
            }),
          };
        },
      }),
    };

    const projects = await new ProjectsService(
      db as unknown as NodePgDatabase<typeof schema>,
    ).findAll('member-1');

    const relationQuery = projectQuery as {
      with: { tasks: { with: { assignees: unknown } } };
    };
    expect(relationQuery.with.tasks.with.assignees).toBeDefined();
    expect(labelsQueryCount).toBe(1);
    expect(projects[0]?.tasks[0]).toMatchObject({
      id: 'task-1',
      labels: [{ id: 'label-1', name: 'Design' }],
      assignees: [{ id: 'member-1', name: 'Member', image: null }],
    });
  });

  it('does not issue a label query when no tasks are returned', async () => {
    const db = {
      query: {
        projects: {
          findMany: () =>
            Promise.resolve([
              {
                id: 'project-1',
                userId: 'owner-1',
                tasks: [],
                user: { plan: 'free' },
              },
            ]),
        },
      },
      select: () => ({
        from: (table: unknown) => {
          if (table === schema.projectMembers) return { where: () => ({}) };
          throw new Error('There are no task labels to query');
        },
      }),
    };

    const projects = await new ProjectsService(
      db as unknown as NodePgDatabase<typeof schema>,
    ).findAll('owner-1');

    expect(projects[0]?.tasks).toEqual([]);
  });
});
