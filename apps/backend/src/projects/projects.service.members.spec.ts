import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../database/schema/index.js';
import { ProjectsService } from './projects.service.js';

describe('ProjectsService project membership', () => {
  const project = {
    id: 'project',
    name: 'Project',
    userId: 'owner',
  };
  const invitee = {
    id: 'invitee',
    name: 'Invitee',
    email: 'member@example.com',
  };
  const now = new Date('2026-01-01T00:00:00.000Z');

  function createService({
    inviteeAccount = invitee,
    memberExists = false,
    pendingInvitationExists = false,
    invitationStatus = 'pending',
    invitationExists = true,
    projectOwned = true,
    pendingInvitations = [],
    queryResults,
  }: {
    inviteeAccount?: typeof invitee | null;
    memberExists?: boolean;
    pendingInvitationExists?: boolean;
    invitationStatus?: string;
    invitationExists?: boolean;
    projectOwned?: boolean;
    pendingInvitations?: { id: string }[];
    queryResults?: unknown[][];
  } = {}) {
    const inserted: { table: unknown; values: unknown }[] = [];
    const updated: { table: unknown; values: Record<string, unknown> }[] = [];
    const deleted: unknown[] = [];
    const results = queryResults ?? [
      projectOwned ? [project] : [],
      inviteeAccount ? [inviteeAccount] : [],
      memberExists ? [{ userId: invitee.id }] : [],
      pendingInvitationExists ? [{ id: 'existing-invitation' }] : [],
      [{ name: 'Owner' }],
    ];
    let queryIndex = 0;

    const query = (result: unknown[]) => {
      const promise = Promise.resolve(result);
      return {
        for: () => promise,
        limit: () => promise,
        then: (
          resolve: (value: unknown[]) => unknown,
          reject: (reason: unknown) => unknown,
        ) => promise.then(resolve, reject),
      };
    };
    const transaction = {
      select: () => {
        const result = results[queryIndex++] ?? [];
        return {
          from: () => ({
            innerJoin: () => ({
              where: () => query(result),
            }),
            where: () => query(result),
          }),
        };
      },
      insert: (table: unknown) => ({
        values: (values: unknown) => {
          inserted.push({ table, values });
          if (table === schema.projectInvitations) {
            return {
              returning: () =>
                Promise.resolve([
                  {
                    ...(values as Record<string, unknown>),
                    status: 'pending',
                    createdAt: now,
                  },
                ]),
            };
          }
          return Promise.resolve();
        },
      }),
      update: (table: unknown) => ({
        set: (values: Record<string, unknown>) => {
          updated.push({ table, values });
          return {
            where: () => ({
              returning: () =>
                Promise.resolve(
                  table === schema.projectInvitations
                    ? [
                        {
                          id: 'invitation',
                          projectId: 'project',
                          inviterUserId: 'owner',
                          inviteeUserId: 'invitee',
                          status: values.status ?? invitationStatus,
                          createdAt: now,
                          respondedAt: values.respondedAt ?? null,
                          updatedAt: values.updatedAt ?? now,
                        },
                      ]
                    : pendingInvitations,
                ),
              then: (
                resolve: (value: undefined) => unknown,
                reject: (reason: unknown) => unknown,
              ) => Promise.resolve(undefined).then(resolve, reject),
            }),
          };
        },
      }),
      delete: (table: unknown) => ({
        where: () => {
          deleted.push(table);
          return Promise.resolve();
        },
      }),
    };
    const database = {
      transaction: (callback: (tx: unknown) => Promise<unknown>) =>
        callback(transaction),
      select: () => ({
        from: () => ({
          innerJoin: () => ({
            innerJoin: () => ({
              where: () => ({
                limit: () =>
                  Promise.resolve(
                    invitationExists
                      ? [
                          {
                            id: 'invitation',
                            projectId: 'project',
                            projectName: 'Project',
                            ownerName: 'Owner',
                            status: invitationStatus,
                            createdAt: now,
                            respondedAt: null,
                          },
                        ]
                      : [],
                  ),
              }),
            }),
          }),
        }),
      }),
    };

    return {
      service: new ProjectsService(
        database as unknown as NodePgDatabase<typeof schema>,
      ),
      inserted,
      updated,
      deleted,
    };
  }

  it('creates a project-bound invitation and notification for an existing account', async () => {
    const { service, inserted } = createService();

    const invitation = await service.inviteMember(
      'owner',
      'project',
      ' MEMBER@example.com ',
    );

    expect(invitation).toMatchObject({
      inviteeUserId: 'invitee',
      email: 'member@example.com',
      status: 'pending',
    });
    const insertedInvitation = inserted.find(
      (entry) => entry.table === schema.projectInvitations,
    )?.values as Record<string, unknown>;
    const notification = inserted.find(
      (entry) => entry.table === schema.notifications,
    )?.values as Record<string, unknown>;
    expect(insertedInvitation).toMatchObject({
      projectId: 'project',
      inviterUserId: 'owner',
      inviteeUserId: 'invitee',
    });
    expect(notification).toMatchObject({
      userId: 'invitee',
      invitationId: insertedInvitation.id,
      title: 'Convite para projeto',
    });
  });

  it('requires an existing account and rejects inviting the owner', async () => {
    const invalidEmail = createService();
    await expect(
      invalidEmail.service.inviteMember('owner', 'project', 'not-an-email'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      invalidEmail.service.inviteMember('owner', 'project', undefined),
    ).rejects.toBeInstanceOf(BadRequestException);

    const missingAccount = createService({ inviteeAccount: null });
    await expect(
      missingAccount.service.inviteMember(
        'owner',
        'project',
        'missing@example.com',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    const selfInvite = createService({
      inviteeAccount: { ...invitee, id: 'owner' },
    });
    await expect(
      selfInvite.service.inviteMember('owner', 'project', invitee.email),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([
    { memberExists: true, expected: ConflictException },
    { pendingInvitationExists: true, expected: ConflictException },
  ])(
    'rejects duplicate membership or pending invitations',
    async ({ memberExists, pendingInvitationExists, expected }) => {
      const { service, inserted } = createService({
        memberExists,
        pendingInvitationExists,
      });

      await expect(
        service.inviteMember('owner', 'project', invitee.email),
      ).rejects.toBeInstanceOf(expected);
      expect(inserted).toHaveLength(0);
    },
  );

  it('allows only the invited account to inspect invitation details', async () => {
    const { service } = createService({ invitationExists: false });

    await expect(
      service.findInvitation('other-user', 'invitation'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('accepts once, creates membership, and marks the invitation notification read', async () => {
    const invalidResponse = createService();
    await expect(
      invalidResponse.service.respondInvitation(
        'invitee',
        'invitation',
        undefined,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const { service, inserted, updated } = createService({
      queryResults: [
        [{ projectId: 'project' }],
        [{ id: 'project' }],
        [
          {
            id: 'invitation',
            projectId: 'project',
            inviterUserId: 'owner',
            inviteeUserId: 'invitee',
            status: 'pending',
            createdAt: now,
            respondedAt: null,
            updatedAt: now,
          },
        ],
        [],
      ],
    });

    await service.respondInvitation('invitee', 'invitation', 'accepted');
    expect(inserted).toContainEqual({
      table: schema.projectMembers,
      values: { projectId: 'project', userId: 'invitee' },
    });
    expect(
      updated.some(
        ({ table, values }) =>
          table === schema.projectInvitations && values.status === 'accepted',
      ),
    ).toBe(true);
    expect(
      updated.some(
        ({ table, values }) =>
          table === schema.notifications && values.readAt instanceof Date,
      ),
    ).toBe(true);
  });

  it('declines without creating membership and prevents a second response', async () => {
    const decline = createService({
      queryResults: [
        [{ projectId: 'project' }],
        [{ id: 'project' }],
        [
          {
            id: 'invitation',
            projectId: 'project',
            inviterUserId: 'owner',
            inviteeUserId: 'invitee',
            status: 'pending',
            createdAt: now,
            respondedAt: null,
            updatedAt: now,
          },
        ],
      ],
    });
    await decline.service.respondInvitation(
      'invitee',
      'invitation',
      'declined',
    );
    expect(
      decline.updated.some(
        ({ table, values }) =>
          table === schema.projectInvitations && values.status === 'declined',
      ),
    ).toBe(true);
    expect(decline.inserted).toHaveLength(0);

    const alreadyAnswered = createService({
      invitationStatus: 'accepted',
      queryResults: [
        [{ projectId: 'project' }],
        [{ id: 'project' }],
        [
          {
            id: 'invitation',
            projectId: 'project',
            inviterUserId: 'owner',
            inviteeUserId: 'invitee',
            status: 'accepted',
            createdAt: now,
            respondedAt: now,
            updatedAt: now,
          },
        ],
      ],
    });
    await expect(
      alreadyAnswered.service.respondInvitation(
        'invitee',
        'invitation',
        'declined',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('requires project ownership to invite and revokes pending invitations on removal', async () => {
    const notOwner = createService({ projectOwned: false });
    await expect(
      notOwner.service.inviteMember('other-user', 'project', invitee.email),
    ).rejects.toBeInstanceOf(NotFoundException);

    const ownerRemoval = createService({ queryResults: [[project]] });
    await expect(
      ownerRemoval.service.removeMember('owner', 'project', 'owner'),
    ).rejects.toBeInstanceOf(BadRequestException);

    const removal = createService({
      pendingInvitations: [{ id: 'invitation' }],
      queryResults: [[project], [{ userId: 'invitee' }]],
    });
    await expect(
      removal.service.removeMember('owner', 'project', 'invitee'),
    ).resolves.toEqual({ success: true });
    expect(removal.deleted).toContain(schema.projectMembers);
    expect(
      removal.updated.some(
        ({ table, values }) =>
          table === schema.projectInvitations && values.status === 'revoked',
      ),
    ).toBe(true);
    expect(
      removal.updated.some(({ table }) => table === schema.notifications),
    ).toBe(true);
  });
});
