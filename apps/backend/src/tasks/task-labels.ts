import { asc, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../database/schema/index.js';

type TaskLabel = Pick<
  typeof schema.projectLabels.$inferSelect,
  'id' | 'projectId' | 'name' | 'color' | 'textColor'
>;

export async function attachTaskLabels<T extends { id: string }>(
  db: NodePgDatabase<typeof schema>,
  tasks: T[],
): Promise<(T & { labels: TaskLabel[] })[]> {
  const labelsByTaskId = new Map<string, TaskLabel[]>();
  const taskIds = tasks.map((task) => task.id);

  if (taskIds.length > 0) {
    const rows = await db
      .select({
        taskId: schema.taskLabels.taskId,
        id: schema.projectLabels.id,
        projectId: schema.projectLabels.projectId,
        name: schema.projectLabels.name,
        color: schema.projectLabels.color,
        textColor: schema.projectLabels.textColor,
      })
      .from(schema.taskLabels)
      .innerJoin(
        schema.projectLabels,
        eq(schema.taskLabels.labelId, schema.projectLabels.id),
      )
      .where(inArray(schema.taskLabels.taskId, taskIds))
      .orderBy(asc(schema.projectLabels.name));

    for (const { taskId, ...label } of rows) {
      const taskLabels = labelsByTaskId.get(taskId) ?? [];
      taskLabels.push(label);
      labelsByTaskId.set(taskId, taskLabels);
    }
  }

  return tasks.map((task) => ({
    ...task,
    labels: labelsByTaskId.get(task.id) ?? [],
  }));
}
