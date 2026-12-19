export function parseRequireEmailVerification(value: string | undefined) {
  if (value === undefined || value.trim() === '') return false;

  switch (value.trim().toLowerCase()) {
    case 'true':
    case '1':
    case 'yes':
      return true;
    case 'false':
    case '0':
    case 'no':
      return false;
    default:
      throw new Error(
        'REQUIRE_EMAIL_VERIFICATION deve ser um booleano: true ou false.',
      );
  }
}
