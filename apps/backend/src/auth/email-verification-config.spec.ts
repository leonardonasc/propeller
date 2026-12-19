import { parseRequireEmailVerification } from './email-verification-config.js';

describe('parseRequireEmailVerification', () => {
  it.each([undefined, '', '  ', 'false', '0', 'no'])(
    'returns false for %s',
    (value) => {
      expect(parseRequireEmailVerification(value)).toBe(false);
    },
  );

  it.each(['true', 'TRUE', '1', 'yes'])('returns true for %s', (value) => {
    expect(parseRequireEmailVerification(value)).toBe(true);
  });

  it('rejects invalid values instead of silently disabling verification', () => {
    expect(() => parseRequireEmailVerification('enabled')).toThrow(
      'REQUIRE_EMAIL_VERIFICATION deve ser um booleano: true ou false.',
    );
  });
});
