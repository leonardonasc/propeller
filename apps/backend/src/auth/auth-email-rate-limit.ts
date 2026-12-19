import { createHash } from 'node:crypto';

const EMAIL_RATE_LIMIT_SCRIPT = `
for index = 1, 4 do
  local current = tonumber(redis.call('GET', KEYS[index]) or '0')
  local limit = tonumber(ARGV[index + 4])
  if current >= limit then
    return index
  end
end

for index = 1, 4 do
  local current = redis.call('INCR', KEYS[index])
  if current == 1 then
    redis.call('EXPIRE', KEYS[index], tonumber(ARGV[index]))
  end
end

return 0
`;

const LIMITS = [1, 5, 90, 2700] as const;
const WINDOW_SECONDS = [60, 60 * 60] as const;
const KEY_PREFIX = 'propeller:{auth-email-limit}';

export interface RedisEvalClient {
  eval(
    script: string,
    numberOfKeys: number,
    ...args: string[]
  ): Promise<unknown>;
}

export class AuthEmailRateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthEmailRateLimitError';
  }
}

export function getAuthEmailRateLimitKeys(email: string, now = Date.now()) {
  const normalizedEmail = email.trim().toLowerCase();
  const emailHash = createHash('sha256').update(normalizedEmail).digest('hex');
  const date = new Date(now);
  const dayKey = date.toISOString().slice(0, 10);
  const monthKey = dayKey.slice(0, 7);

  return [
    `${KEY_PREFIX}:recipient:${emailHash}:minute`,
    `${KEY_PREFIX}:recipient:${emailHash}:hour`,
    `${KEY_PREFIX}:global:day:${dayKey}`,
    `${KEY_PREFIX}:global:month:${monthKey}`,
  ];
}

export function getAuthEmailRateLimitTTLs(now = Date.now()) {
  const date = new Date(now);
  const nextUtcDay = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 1,
  );
  const nextUtcMonth = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    1,
  );

  return [
    WINDOW_SECONDS[0],
    WINDOW_SECONDS[1],
    Math.ceil((nextUtcDay - now) / 1000),
    Math.ceil((nextUtcMonth - now) / 1000),
  ];
}

export async function assertAuthEmailRateLimit(
  redis: RedisEvalClient,
  email: string,
  now = Date.now(),
): Promise<void> {
  const keys = getAuthEmailRateLimitKeys(email, now);
  const ttls = getAuthEmailRateLimitTTLs(now);
  const result = Number(
    await redis.eval(
      EMAIL_RATE_LIMIT_SCRIPT,
      keys.length,
      ...keys,
      ...ttls.map(String),
      ...LIMITS.map(String),
    ),
  );

  switch (result) {
    case 0:
      return;
    case 1:
      throw new AuthEmailRateLimitError(
        'Aguarde um minuto antes de solicitar outro email.',
      );
    case 2:
      throw new AuthEmailRateLimitError(
        'Limite de emails de autenticação atingido. Tente em uma hora.',
      );
    case 3:
      throw new AuthEmailRateLimitError(
        'Limite diário de emails de autenticação atingido.',
      );
    case 4:
      throw new AuthEmailRateLimitError(
        'Limite mensal de emails de autenticação atingido.',
      );
    default:
      throw new AuthEmailRateLimitError(
        'Não foi possível validar o limite de emails.',
      );
  }
}

export { EMAIL_RATE_LIMIT_SCRIPT };
