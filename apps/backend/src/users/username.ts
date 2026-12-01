export function normalizeUsername(value: unknown) {
  return typeof value === 'string'
    ? value.trim().replace(/^@/, '').toLowerCase()
    : '';
}

export function isValidUsername(value: string) {
  return /^[a-z0-9_]{3,20}$/.test(value);
}

export function isUsernameUniqueViolation(error: unknown) {
  if (!error || typeof error !== 'object' || !('code' in error)) return false;
  if (error.code !== '23505') return false;
  return (
    !('constraint' in error) || error.constraint === 'user_username_unique'
  );
}
