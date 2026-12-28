#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/b62c61f765fd4d1bba05b2e14c675c4fa7254a7fdd34edcff975a57d8f86f0d7/contract';
import startContract from '../../snapshots/b62c61f765fd4d1bba05b2e14c675c4fa7254a7fdd34edcff975a57d8f86f0d7/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/d4c5d61e3221599fa349c2a1b01e693b13a3b49f0eeb1ea6990397f52940f9db/contract';
import endContract from '../../snapshots/d4c5d61e3221599fa349c2a1b01e693b13a3b49f0eeb1ea6990397f52940f9db/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Food',
        columns: [
          col('brand', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('carbs', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('deletedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('fat', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('gtin', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('isPublic', 'bool', { notNull: true, codecRef: { codecId: 'pg/bool@1' } }),
          col('kcal', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('protein', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('publicGtin', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('unit', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Food',
        constraint: 'Food_publicGtin_key',
        columns: ['publicGtin'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Food',
        constraint: 'Food_userId_gtin_key',
        columns: ['userId', 'gtin'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Food',
        index: 'Food_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Food',
        foreignKey: {
          name: 'Food_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
