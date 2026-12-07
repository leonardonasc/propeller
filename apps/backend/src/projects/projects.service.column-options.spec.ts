import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../database/schema/index.js';
import { ProjectsService } from './projects.service.js';

const activeOptions = [
  {
    id: 'icon-list',
    kind: 'icon',
    label: 'Lista',
    value: 'list',
    enabled: true,
    position: 0,
  },
  {
    id: 'icon-clock',
    kind: 'icon',
    label: 'Relógio',
    value: 'clock',
    enabled: true,
    position: 1,
  },
  {
    id: 'color-gray',
    kind: 'color',
    label: 'Cinza',
    value: '#94a3b8',
    enabled: true,
    position: 0,
  },
  {
    id: 'color-blue',
    kind: 'color',
    label: 'Azul',
    value: '#3b82f6',
    enabled: true,
    position: 1,
  },
];

describe('ProjectsService column options', () => {
  function createService({
    projectOwned = true,
    columns = [],
    optionRows = activeOptions,
  }: {
    projectOwned?: boolean;
    columns?: schema.ProjectColumn[];
    optionRows?: typeof activeOptions;
  } = {}) {
    let savedColumns: schema.ProjectColumn[] | undefined;
    const transaction = {
      select: () => ({
        from: (table: unknown) => ({
          where: () => {
            if (table === schema.user) {
              return { for: () => Promise.resolve([{ plan: 'premium' }]) };
            }
            if (table === schema.projects) {
              return {
                for: () =>
                  Promise.resolve(
                    projectOwned ? [{ id: 'project', columns }] : [],
                  ),
              };
            }
            return {
              for: () =>
                Promise.resolve(
                  optionRows.filter((option) => option.kind === 'color'),
                ),
            };
          },
        }),
      }),
      update: () => ({
        set: (values: { columns: schema.ProjectColumn[] }) => {
          savedColumns = values.columns;
          return { where: () => Promise.resolve([]) };
        },
      }),
    };
    const database = {
      transaction: (callback: (tx: unknown) => Promise<unknown>) =>
        callback(transaction),
    };
    return {
      service: new ProjectsService(
        database as unknown as NodePgDatabase<typeof schema>,
      ),
      savedColumns: () => savedColumns,
    };
  }

  it('stores the selected global icon and color references on a new column', async () => {
    const { service, savedColumns } = createService();

    const column = await service.createColumn('owner', 'project', {
      name: 'Revisão',
      iconOptionId: 'icon-clock',
      colorOptionId: 'color-blue',
    });

    expect(column).toMatchObject({
      name: 'Revisão',
      iconOptionId: 'icon-clock',
      colorOptionId: 'color-blue',
    });
    expect(savedColumns()).toEqual([column]);
  });

  it('keeps default icons and uses an enabled color for default columns', async () => {
    const enabledOptions = [activeOptions[1], activeOptions[3]];
    let insertedProject: Record<string, unknown> | undefined;
    const transaction = {
      select: () => ({
        from: (table: unknown) => ({
          where: () => {
            if (table === schema.user) {
              return { for: () => Promise.resolve([{ plan: 'premium' }]) };
            }
            if (table === schema.projects) {
              return Promise.resolve([{ position: 5 }]);
            }
            return {
              for: () =>
                Promise.resolve(
                  enabledOptions.filter((option) => option.kind === 'color'),
                ),
            };
          },
        }),
      }),
      insert: () => ({
        values: (values: Record<string, unknown>) => ({
          returning: () => {
            insertedProject = values;
            return Promise.resolve([values]);
          },
        }),
      }),
    };
    const database = {
      transaction: (callback: (tx: unknown) => Promise<unknown>) =>
        callback(transaction),
    };
    const service = new ProjectsService(
      database as unknown as NodePgDatabase<typeof schema>,
    );

    const project = await service.create('owner', { name: 'Novo projeto' });
    const columns = project.columns;

    expect(columns).toHaveLength(2);
    expect(columns.some((column) => column.id === 'completed')).toBe(false);
    expect(columns.map((column) => column.iconOptionId)).toEqual([
      'icon-list',
      'icon-clock',
    ]);
    expect(
      columns.every((column) => column.colorOptionId === 'color-blue'),
    ).toBe(true);
    expect(insertedProject).toMatchObject({ position: 6, columns });
  });

  it('rejects icon IDs that are not in the icon registry', async () => {
    const { service } = createService();

    await expect(
      service.createColumn('owner', 'project', {
        name: 'Revisão',
        iconOptionId: 'icon-unknown',
        colorOptionId: 'color-blue',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts a registered icon without a global icon option row', async () => {
    const disabledIcons = activeOptions.map((option) =>
      option.kind === 'icon' ? { ...option, enabled: false } : option,
    );
    const { service } = createService({ optionRows: disabledIcons });

    await expect(
      service.createColumn('owner', 'project', {
        name: 'Review',
        iconOptionId: 'icon-rocket',
        colorOptionId: 'color-blue',
      }),
    ).resolves.toMatchObject({ iconOptionId: 'icon-rocket' });
  });

  it('preserves a disabled option already assigned to a legacy column', async () => {
    const column: schema.ProjectColumn = {
      id: 'custom',
      name: 'Revisão',
      position: 0,
      isCustom: true,
      iconOptionId: 'icon-clock',
      colorOptionId: 'color-disabled',
    };
    const disabledIcons = activeOptions.map((option) =>
      option.id === 'icon-clock' ? { ...option, enabled: false } : option,
    );
    const { service } = createService({
      columns: [column],
      optionRows: disabledIcons,
    });

    await expect(
      service.renameColumn('owner', 'project', 'custom', {
        name: 'Revisão atualizada',
        iconOptionId: 'icon-clock',
        colorOptionId: 'color-disabled',
      }),
    ).resolves.toMatchObject({
      name: 'Revisão atualizada',
      iconOptionId: 'icon-clock',
      colorOptionId: 'color-disabled',
    });
  });

  it('allows removing an icon from one column', async () => {
    const column: schema.ProjectColumn = {
      id: 'custom',
      name: 'Review',
      position: 0,
      isCustom: true,
      iconOptionId: 'icon-clock',
      colorOptionId: 'color-blue',
    };
    const { service } = createService({ columns: [column] });

    const updated = await service.renameColumn('owner', 'project', 'custom', {
      name: 'Review',
      iconOptionId: null,
      colorOptionId: 'color-blue',
    });

    expect(updated.iconOptionId).toBeUndefined();
  });

  it('does not allow modifying columns of another user’s project', async () => {
    const { service } = createService({ projectOwned: false });

    await expect(
      service.createColumn('other-user', 'project', {
        name: 'Revisão',
        iconOptionId: 'icon-clock',
        colorOptionId: 'color-blue',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
