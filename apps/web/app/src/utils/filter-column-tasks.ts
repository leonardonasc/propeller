import type { Task } from "../schemas/tasks";
import { filterTasksByLabelIds } from "./filter-tasks-by-labels";

export type ColumnTaskSort = "custom" | "title" | "updated";

export interface ColumnTaskFilters {
    labelIds: string[];
    priorities: Task["priority"][];
    updatedFrom: string;
    updatedTo: string;
    sort: ColumnTaskSort;
}

export const DEFAULT_COLUMN_TASK_FILTERS: ColumnTaskFilters = {
    labelIds: [],
    priorities: [],
    updatedFrom: "",
    updatedTo: "",
    sort: "custom",
};

export function getColumnTaskFilterCount(filters: ColumnTaskFilters) {
    return Number(filters.labelIds.length > 0)
        + Number(filters.priorities.length > 0)
        + Number(Boolean(filters.updatedFrom || filters.updatedTo));
}

export function filterAndSortColumnTasks(
    tasks: readonly Task[],
    filters: ColumnTaskFilters,
    projectLabelIds: readonly string[],
) {
    let visibleTasks = filterTasksByLabelIds(tasks, projectLabelIds);
    visibleTasks = filterTasksByLabelIds(visibleTasks, filters.labelIds);

    if (filters.priorities.length > 0) {
        const priorities = new Set(filters.priorities);
        visibleTasks = visibleTasks.filter((task) => priorities.has(task.priority));
    }

    const updatedFrom = filters.updatedFrom
        ? new Date(`${filters.updatedFrom}T00:00:00`)
        : null;
    const updatedTo = filters.updatedTo
        ? new Date(`${filters.updatedTo}T00:00:00`)
        : null;
    if (updatedTo) updatedTo.setDate(updatedTo.getDate() + 1);

    if (updatedFrom || updatedTo) {
        visibleTasks = visibleTasks.filter((task) => {
            const updatedAt = task.updatedAt.getTime();
            return Number.isFinite(updatedAt)
                && (!updatedFrom || updatedAt >= updatedFrom.getTime())
                && (!updatedTo || updatedAt < updatedTo.getTime());
        });
    }

    if (filters.sort === "title") {
        return visibleTasks.sort((first, second) =>
            first.title.localeCompare(second.title, "pt-BR", {
                numeric: true,
                sensitivity: "base",
            }) || first.position - second.position || first.id.localeCompare(second.id),
        );
    }

    if (filters.sort === "updated") {
        return visibleTasks.sort((first, second) =>
            second.updatedAt.getTime() - first.updatedAt.getTime()
            || first.position - second.position
            || first.id.localeCompare(second.id),
        );
    }

    return visibleTasks;
}
