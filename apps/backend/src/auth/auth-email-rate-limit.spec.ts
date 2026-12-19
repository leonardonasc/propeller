import {
  assertAuthEmailRateLimit,
  getAuthEmailRateLimitKeys,
  getAuthEmailRateLimitTTLs,
  type RedisEvalClient,
} from './auth-email-rate-limit.js';

type Counter = { value: number; expiresAt: number };

class AtomicMemoryRedis implements RedisEvalClient {
  private readonly counters = new Map<string, Counter>();

  constructor(private now: number) {}

  setTime(now: number) {
    this.now = now;
  }

  set(key: string, value: number, ttlSeconds: number) {
    this.counters.set(key, {
      value,
      expiresAt: this.now + ttlSeconds * 1000,
    });
  }

  eval(_script: string, keyCount: number, ...args: string[]): Promise<number> {
    const keys = args.slice(0, keyCount);
    const ttls = args.slice(keyCount, keyCount * 2).map(Number);
    const limits = args.slice(keyCount * 2).map(Number);

    for (let index = 0; index < keyCount; index += 1) {
      const counter = this.getCounter(keys[index]);
      if ((counter?.value ?? 0) >= limits[index]) {
        return Promise.resolve(index + 1);
      }
    }

    for (let index = 0; index < keyCount; index += 1) {
      const key = keys[index];
      const counter = this.getCounter(key);
      if (counter) counter.value += 1;
      else {
        this.counters.set(key, {
          value: 1,
          expiresAt: this.now + ttls[index] * 1000,
        });
      }
    }

    return Promise.resolve(0);
  }

  private getCounter(key: string) {
    const counter = this.counters.get(key);
    if (counter && counter.expiresAt <= this.now) {
      this.counters.delete(key);
      return undefined;
    }
    return counter;
  }
}

describe('auth email rate limit', () => {
  const start = Date.UTC(2026, 0, 15, 12);
  let redis: AtomicMemoryRedis;

  beforeEach(() => {
    redis = new AtomicMemoryRedis(start);
  });

  it('limits each normalized recipient to one email per minute and five per hour', async () => {
    await assertAuthEmailRateLimit(redis, ' Person@example.com ', start);
    await expect(
      assertAuthEmailRateLimit(redis, 'person@example.com', start + 59_999),
    ).rejects.toThrow('Aguarde um minuto');

    for (let index = 1; index < 5; index += 1) {
      redis.setTime(start + index * 60_000);
      await assertAuthEmailRateLimit(
        redis,
        'person@example.com',
        start + index * 60_000,
      );
    }
    redis.setTime(start + 5 * 60_000);
    await expect(
      assertAuthEmailRateLimit(redis, 'person@example.com', start + 5 * 60_000),
    ).rejects.toThrow('Limite de emails de autenticação atingido.');
  });

  it('atomically admits only one simultaneous email per recipient', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 40 }, () =>
        assertAuthEmailRateLimit(redis, 'person@example.com', start),
      ),
    );

    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(39);
  });

  it('atomically keeps the global daily count within 90', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 120 }, (_, index) =>
        assertAuthEmailRateLimit(redis, `person${index}@example.com`, start),
      ),
    );

    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(90);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(30);
  });

  it('allows new minute, hour, and day windows after their keys expire', async () => {
    await assertAuthEmailRateLimit(redis, 'person@example.com', start);
    redis.setTime(start + 60_000);
    await assertAuthEmailRateLimit(redis, 'person@example.com', start + 60_000);

    redis.setTime(start + 60 * 60_000);
    await assertAuthEmailRateLimit(
      redis,
      'person@example.com',
      start + 60 * 60_000,
    );

    const nextDay = Date.UTC(2026, 0, 16, 0, 0);
    redis.setTime(nextDay);
    await assertAuthEmailRateLimit(redis, 'person@example.com', nextDay);
  });

  it('enforces and expires the monthly quota at the UTC month boundary', async () => {
    const monthlyKey = getAuthEmailRateLimitKeys('seed@example.com', start)[3];
    redis.set(monthlyKey, 2699, 30 * 24 * 60 * 60);
    await assertAuthEmailRateLimit(redis, 'first@example.com', start);
    redis.setTime(start + 60_000);
    await expect(
      assertAuthEmailRateLimit(redis, 'second@example.com', start + 60_000),
    ).rejects.toThrow('Limite mensal de emails de autenticação atingido.');

    const nextMonth = Date.UTC(2026, 1, 1, 0, 0);
    redis.setTime(nextMonth);
    await assertAuthEmailRateLimit(redis, 'second@example.com', nextMonth);
  });

  it('expires daily and monthly counters at their UTC boundaries', () => {
    const beforeMidnight = Date.UTC(2026, 0, 31, 23, 59, 59);
    const [minuteTtl, hourTtl, dailyTtl, monthlyTtl] =
      getAuthEmailRateLimitTTLs(beforeMidnight);

    expect(minuteTtl).toBe(60);
    expect(hourTtl).toBe(3600);
    expect(dailyTtl).toBe(1);
    expect(monthlyTtl).toBe(1);
  });

  it('fails closed when Redis is unavailable', async () => {
    const unavailableRedis: RedisEvalClient = {
      eval: () => Promise.reject(new Error('Redis unavailable')),
    };

    await expect(
      assertAuthEmailRateLimit(unavailableRedis, 'person@example.com', start),
    ).rejects.toThrow('Redis unavailable');
  });
});
