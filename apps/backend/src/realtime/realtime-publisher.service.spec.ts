import { EventEmitter } from 'node:events';
import type { Redis } from 'ioredis';
import { RealtimePublisherService } from './realtime-publisher.service.js';

class FakeRedis extends EventEmitter {
  status = 'wait';
  connectCalls = 0;
  disconnectCalls = 0;
  connectImplementation: () => Promise<void> = () => {
    this.status = 'ready';
    this.emit('ready');
    return Promise.resolve();
  };
  publishImplementation: () => Promise<number> = () => Promise.resolve(1);

  connect() {
    this.connectCalls += 1;
    this.status = 'connecting';
    return this.connectImplementation();
  }

  disconnect() {
    this.disconnectCalls += 1;
    this.status = 'end';
  }

  publish() {
    return this.publishImplementation();
  }

  quit() {
    return Promise.resolve('OK');
  }
}

type TestableService = {
  getRedis(url: string): Promise<Redis>;
  createRedis(url: string): Redis;
  publish(channel: string, payload: { eventId: string }): Promise<void>;
  redis: Redis | null;
};

function makeService(clients: FakeRedis[]) {
  const service = new RealtimePublisherService() as unknown as TestableService;
  service.createRedis = () => clients.shift() as Redis;
  return service;
}

describe('RealtimePublisherService Redis connection lifecycle', () => {
  it('shares one cold-start connection and waits until Redis is ready', async () => {
    const client = new FakeRedis();
    client.connectImplementation = () => Promise.resolve();
    const service = makeService([client]);

    const first = service.getRedis('redis://test');
    const second = service.getRedis('redis://test');

    expect(second).toBe(first);
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(client.connectCalls).toBe(1);
    expect(client.status).toBe('connecting');

    client.status = 'ready';
    client.emit('ready');
    const [firstClient, secondClient] = await Promise.all([first, second]);

    expect(firstClient).toBe(client);
    expect(secondClient).toBe(client);
    expect(firstClient.status).toBe('ready');
  });

  it('reconnects after a stale connection fails without clearing the replacement', async () => {
    let rejectOldConnect!: (error: Error) => void;
    const oldClient = new FakeRedis();
    oldClient.connectImplementation = () =>
      new Promise((_, reject) => {
        rejectOldConnect = reject;
      });
    const newClient = new FakeRedis();
    const service = makeService([oldClient, newClient]);

    const oldConnection = service.getRedis('redis://test');
    await new Promise<void>((resolve) => setImmediate(resolve));
    oldClient.status = 'end';
    const replacementConnection = service.getRedis('redis://test');
    const replacement = await replacementConnection;

    rejectOldConnect(new Error('old connection failed'));
    await expect(oldConnection).rejects.toThrow('old connection failed');

    expect(await service.getRedis('redis://test')).toBe(replacement);
    expect(service.redis).toBe(replacement);
    expect(oldClient.disconnectCalls).toBe(1);
    expect(newClient.disconnectCalls).toBe(0);
  });

  it('does not disconnect a replacement when an older realtime publish fails', async () => {
    const oldClient = new FakeRedis();
    oldClient.status = 'ready';
    let rejectOldPublish!: (error: Error) => void;
    oldClient.publishImplementation = () =>
      new Promise((_, reject) => {
        rejectOldPublish = reject;
      });
    const newClient = new FakeRedis();
    const service = makeService([newClient]);
    service.redis = oldClient as Redis;
    const previousRedisUrl = process.env.REDIS_URL;
    process.env.REDIS_URL = 'redis://test';

    try {
      const oldPublish = service.publish('project:test', { eventId: 'old' });
      await Promise.resolve();

      oldClient.status = 'end';
      await service.publish('project:test', { eventId: 'new' });
      const replacement = service.redis;

      rejectOldPublish(new Error('old publish failed'));
      await oldPublish;

      expect(service.redis).toBe(replacement);
      expect(newClient.disconnectCalls).toBe(0);
      expect(oldClient.disconnectCalls).toBe(1);
    } finally {
      if (previousRedisUrl === undefined) delete process.env.REDIS_URL;
      else process.env.REDIS_URL = previousRedisUrl;
    }
  });
});
