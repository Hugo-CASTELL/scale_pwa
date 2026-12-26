#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/42c74eebb333b5085cf56f634a2549568f465ae81705ceff6090207b35b72ace/contract';
import startContract from '../../snapshots/42c74eebb333b5085cf56f634a2549568f465ae81705ceff6090207b35b72ace/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/b62c61f765fd4d1bba05b2e14c675c4fa7254a7fdd34edcff975a57d8f86f0d7/contract';
import endContract from '../../snapshots/b62c61f765fd4d1bba05b2e14c675c4fa7254a7fdd34edcff975a57d8f86f0d7/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Plan',
        columns: [
          col('data', 'json', { codecRef: { codecId: 'pg/json@1' } }),
          col('deletedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('from', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('result', 'json', { codecRef: { codecId: 'pg/json@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('version', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('planVersion', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addUnique({
        schema: 'public',
        table: 'Plan',
        constraint: 'Plan_userId_from_key',
        columns: ['userId', 'from'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Plan',
        index: 'Plan_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Plan',
        index: 'Plan_userId_version_idx_1a80c6cd',
        columns: ['userId', 'version'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Plan',
        foreignKey: {
          name: 'Plan_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
