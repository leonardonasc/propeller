/* eslint-disable @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment */
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { CalendarService } from './calendar.service.js';

const event = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'event-1',
  userId: 'owner-1',
  title: 'Reunião',
  description: null,
  startsAt: new Date('2026-12-12T15:00:00.000Z'),
  endsAt: new Date('2026-12-12T16:00:00.000Z'),
  allDay: false,
  visibility: 'personal',
  projectId: null,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
  ...overrides,
});

describe('CalendarService', () => {
  const realtime = {
    publishAgendaChanged: jest.fn(),
    publishNotificationChanged: jest.fn(),
  };
  let db: Record<string, any>;
  let service: CalendarService;

  beforeEach(() => {
    jest.clearAllMocks();
    db = { query: { calendarEvents: { findFirst: jest.fn() } } };
    service = new CalendarService(db as never, realtime as never);
  });

  it('creates a private event and leaves its source user attached', async () => {
    const created = event();
    const returning = jest.fn().mockResolvedValue([created]);
    const values = jest.fn(() => ({ returning }));
    const tx = { insert: jest.fn(() => ({ values })) };
    db.transaction = (work: (transaction: typeof tx) => Promise<unknown>) =>
      work(tx);

    const result = await service.create('owner-1', {
      title: 'Reunião',
      startsAt: '2026-12-12T15:00:00.000Z',
      endsAt: '2026-12-12T16:00:00.000Z',
    });

    expect(result).toEqual(created);
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'owner-1',
        visibility: 'personal',
        projectId: null,
      }),
    );
    expect(realtime.publishAgendaChanged).not.toHaveBeenCalled();
  });

  it('rejects an event whose end is not after its start before writing', async () => {
    await expect(
      service.create('owner-1', {
        title: 'Reunião',
        startsAt: '2026-12-12T15:00:00.000Z',
        endsAt: '2026-12-12T15:00:00.000Z',
      }),
    ).rejects.toThrow('término deve ser posterior');
    expect(db.transaction).toBeUndefined();
  });

  it('does not disclose private events to another user', async () => {
    db.query.calendarEvents.findFirst.mockResolvedValue(event());
    db.delete = jest.fn();

    await expect(service.remove('intruder', 'event-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(db.delete).not.toHaveBeenCalled();
  });

  it('rejects shared event creation for users outside the project', async () => {
    const limit = jest.fn().mockResolvedValue([]);
    const where = jest.fn(() => ({ limit }));
    const leftJoin = jest.fn(() => ({ where }));
    const from = jest.fn(() => ({ leftJoin }));
    db.select = jest.fn(() => ({ from }));
    db.transaction = jest.fn();

    await expect(
      service.create('intruder', {
        title: 'Review',
        startsAt: '2026-12-12T15:00:00.000Z',
        endsAt: '2026-12-12T16:00:00.000Z',
        visibility: 'shared',
        projectId: 'project-1',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it('claims reminders in a transaction and publishes only after its transaction completes', async () => {
    const execute = jest.fn().mockResolvedValue({ rows: [] });
    db.transaction = async (
      work: (transaction: { execute: typeof execute }) => Promise<unknown>,
    ) => work({ execute });

    await expect(service.processDueReminders()).resolves.toEqual({
      processed: 0,
    });
    expect(execute).toHaveBeenCalledTimes(2);
    expect(realtime.publishNotificationChanged).not.toHaveBeenCalled();
  });
});
