import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import {
  assertAuthEmailRateLimit,
  AuthEmailRateLimitError,
} from '../auth/auth-email-rate-limit.js';

@Injectable()
export class RealtimePublisherService implements OnModuleDestroy {
  private readonly logger = new Logger(RealtimePublisherService.name);
  private redis: Redis | null = null;
  private redisConnectionPromise: Promise<Redis> | null = null;
  private redisConnectingClient: Redis | null = null;
  private redisUrlMissingLogged = false;

  async publishNotificationChanged(
    userId: string,
    eventId = crypto.randomUUID(),
  ) {
    await this.publish(`notifications:${userId}`, { eventId });
  }

  async publishAgendaChanged(projectId: string, eventId = crypto.randomUUID()) {
    await this.publish(`project:${projectId}`, {
      eventId,
      sourceId: 'agenda-api',
      scope: 'agenda',
      reason: 'change',
    });
  }

  async publishProjectMembershipChanged(
    projectId: string,
    eventId = crypto.randomUUID(),
  ) {
    await this.publish(`project:${projectId}`, {
      eventId,
      sourceId: 'project-api',
      scope: 'members',
      reason: 'membership',
    });
  }

  async assertAuthEmailRateLimit(email: string) {
    const url = process.env.REDIS_URL ?? process.env.UPSTASH_REDIS_URL;
    if (!url) {
      throw new Error(
        'Auth email was not sent because REDIS_URL is not configured.',
      );
    }

    let redis: Redis | null = null;
    try {
      redis = await this.getRedis(url);
      await assertAuthEmailRateLimit(redis, email);
    } catch (error) {
      if (error instanceof AuthEmailRateLimitError) throw error;

      if (redis) this.discardRedis(redis);
      throw new Error(
        'Auth email was not sent because the Redis rate limit is unavailable.',
        { cause: error },
      );
    }
  }

  async onModuleDestroy() {
    const redis = this.redis;
    this.redis = null;
    this.redisConnectionPromise = null;
    this.redisConnectingClient = null;
    if (redis) {
      await redis.quit().catch(() => redis.disconnect());
    }
  }

  private async publish(
    channel: string,
    payload: {
      eventId: string;
      sourceId?: string;
      scope?: string;
      reason?: string;
    },
  ) {
    const url = process.env.REDIS_URL ?? process.env.UPSTASH_REDIS_URL;
    if (!url) {
      if (!this.redisUrlMissingLogged) {
        this.logger.warn(
          'Realtime publishing is disabled because REDIS_URL is not configured.',
        );
        this.redisUrlMissingLogged = true;
      }
      return;
    }

    let redis: Redis | null = null;
    try {
      redis = await this.getRedis(url);
      await redis.publish(channel, JSON.stringify(payload));
    } catch {
      if (redis) this.discardRedis(redis);
      this.logger.warn(
        'Realtime notification publication failed; database changes remain saved.',
      );
    }
  }

  private getRedis(url: string): Promise<Redis> {
    if (this.redis?.status === 'ready') {
      return Promise.resolve(this.redis);
    }

    if (this.redis?.status === 'end') {
      const endedClient = this.redis;
      this.redis = null;
      if (this.redisConnectingClient === endedClient) {
        this.redisConnectionPromise = null;
        this.redisConnectingClient = null;
      }
    }

    if (this.redisConnectionPromise) return this.redisConnectionPromise;

    const redis = this.redis ?? this.createRedis(url);
    this.redis = redis;

    const connectionPromise = Promise.resolve().then(async () => {
      try {
        if (redis.status === 'wait') await redis.connect();
        if (redis.status !== 'ready') await this.waitForRedisReady(redis);
        if (this.redis !== redis) {
          throw new Error(
            'Redis connection was replaced before becoming ready.',
          );
        }
        return redis;
      } catch (error) {
        if (this.redis === redis) this.redis = null;
        if (this.redisConnectionPromise === connectionPromise) {
          this.redisConnectionPromise = null;
          this.redisConnectingClient = null;
        }
        redis.disconnect();
        throw error;
      } finally {
        if (this.redisConnectionPromise === connectionPromise) {
          this.redisConnectionPromise = null;
          this.redisConnectingClient = null;
        }
      }
    });

    this.redisConnectionPromise = connectionPromise;
    this.redisConnectingClient = redis;
    return connectionPromise;
  }

  private createRedis(url: string) {
    const redis = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      retryStrategy: (count) => Math.min(count * 250, 5000),
      enableOfflineQueue: false,
      connectTimeout: 3000,
    });
    redis.on('error', () => undefined);
    return redis;
  }

  private waitForRedisReady(redis: Redis): Promise<void> {
    if (redis.status === 'ready') return Promise.resolve();

    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timeout);
        redis.off('ready', onReady);
        redis.off('error', onError);
        redis.off('end', onEnd);
      };
      const finish = (error?: Error) => {
        cleanup();
        if (error) reject(error);
        else resolve();
      };
      const onReady = () => finish();
      const onError = (error: Error) => finish(error);
      const onEnd = () =>
        finish(new Error('Redis connection ended before ready.'));
      const timeout = setTimeout(
        () => finish(new Error('Timed out waiting for Redis to become ready.')),
        3000,
      );
      timeout.unref();

      redis.once('ready', onReady);
      redis.once('error', onError);
      redis.once('end', onEnd);
      if (redis.status === 'ready') finish();
    });
  }

  private discardRedis(redis: Redis) {
    if (this.redis === redis) {
      this.redis = null;
      if (this.redisConnectingClient === redis) {
        this.redisConnectionPromise = null;
        this.redisConnectingClient = null;
      }
    }
    redis.disconnect();
  }
}
