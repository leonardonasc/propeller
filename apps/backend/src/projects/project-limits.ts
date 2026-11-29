export const FREE_PROJECT_LIMIT = 2;
export const FREE_CUSTOM_COLUMNS_PER_PROJECT = 1;

export function canCreateProject(plan: string, activeProjectCount: number) {
  return plan === 'premium' || activeProjectCount < FREE_PROJECT_LIMIT;
}

export function canCreateCustomColumn(plan: string, customColumnCount: number) {
  return (
    plan === 'premium' ||
    customColumnCount < FREE_CUSTOM_COLUMNS_PER_PROJECT
  );
}
