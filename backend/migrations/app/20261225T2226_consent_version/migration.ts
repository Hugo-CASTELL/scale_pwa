#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/42c74eebb333b5085cf56f634a2549568f465ae81705ceff6090207b35b72ace/contract';
import endContract from '../../snapshots/42c74eebb333b5085cf56f634a2549568f465ae81705ceff6090207b35b72ace/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/484a3a417b78ecec33cc52ce6aac070e4745e97f474c540f291866b25dce988e/contract';
import startContract from '../../snapshots/484a3a417b78ecec33cc52ce6aac070e4745e97f474c540f291866b25dce988e/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('consentVersion', 'int4', {
          notNull: true,
          default: lit(1),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
