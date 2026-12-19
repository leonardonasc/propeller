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

    try {
      await assertAuthEmailRateLimit(await this.getRedis(url), email);
    } catch (error) {
      if (error instanceof AuthEmailRateLimitError) throw error;

      const current = this.redis;
      this.redis = null;
      current?.disconnect();
      throw new Error(
        'Auth email was not sent because the Redis rate limit is unavailable.',
        { cause: error },
      );
    }
  }

  async onModuleDestroy() {
    if (this.redis) {
      await this.redis.quit().catch(() => this.redis?.disconnect());
      this.redis = null;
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

    try {
      const redis = await this.getRedis(url);
      await redis.publish(channel, JSON.stringify(payload));
    } catch {
      const current = this.redis;
      this.redis = null;
      current?.disconnect();
      this.logger.warn(
        'Realtime notification publication failed; database changes remain saved.',
      );
    }
  }

  private async getRedis(url: string) {
    if (!this.redis || this.redis.status === 'end') {
      this.redis = new Redis(url, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        retryStrategy: (count) => Math.min(count * 250, 5000),
        enableOfflineQueue: false,
        connectTimeout: 3000,
      });
      this.redis.on('error', () => undefined);
    }
    if (this.redis.status === 'wait') await this.redis.connect();
    return this.redis;
  }
}
