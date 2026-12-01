interface TaskWithLabels {
  labels: readonly { id: string }[];
}

export function filterTasksByLabelIds<T extends TaskWithLabels>(
  tasks: readonly T[],
  selectedLabelIds: readonly string[],
): T[] {
  if (selectedLabelIds.length === 0) {
    return [...tasks];
  }

  const selectedIds = new Set(selectedLabelIds);
  return tasks.filter((task) =>
    task.labels.some((label) => selectedIds.has(label.id)),
  );
}
