import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../database/schema/index.js';
import { ProjectsService } from './projects.service.js';

const user = (id: string) => ({ id, name: `Member ${id}`, image: null });

describe('ProjectsService task assignee hydration', () => {
  async function loadProject(assignees: ReturnType<typeof user>[]) {
    let relationQuery: unknown;
    const project = {
      id: 'project-1',
      userId: 'owner-1',
      tasks: [
        {
          id: 'task-1',
          status: 'todo',
          assignees: assignees.map((assignedUser) => ({ user: assignedUser })),
        },
      ],
      user: { plan: 'premium' },
    };
    const db = {
      query: {
        projects: {
          findFirst: (query: unknown) => {
            relationQuery = query;
            return Promise.resolve(project);
          },
        },
      },
      select: () => ({
        from: (table: unknown) =>
          table === schema.projectMembers
            ? { where: () => ({}) }
            : {
                innerJoin: () => ({
                  where: () => ({ orderBy: () => Promise.resolve([]) }),
                }),
              },
      }),
    };
    const result = await new ProjectsService(
      db as unknown as NodePgDatabase<typeof schema>,
    ).findOne('owner-1', 'project-1');
    return { result, relationQuery };
  }

  it.each([
    { assignees: [] },
    { assignees: [user('member-1')] },
    { assignees: [user('member-1'), user('member-2')] },
  ])(
    'returns persisted assignees from the initial project query',
    async ({ assignees }) => {
      const { result, relationQuery } = await loadProject(assignees);

      expect(
        (relationQuery as { with: { tasks: { with: { assignees: unknown } } } })
          .with.tasks.with.assignees,
      ).toBeDefined();
      expect(result.tasks[0]?.assignees).toEqual(assignees);
    },
  );

  it('does not return a previously loaded assignee after the relation is removed', async () => {
    const { result } = await loadProject([]);

    expect(result.tasks[0]?.assignees).toEqual([]);
  });
});
