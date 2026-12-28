#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/d4c5d61e3221599fa349c2a1b01e693b13a3b49f0eeb1ea6990397f52940f9db/contract';
import startContract from '../../snapshots/d4c5d61e3221599fa349c2a1b01e693b13a3b49f0eeb1ea6990397f52940f9db/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/ee60fcbb6aa7c27819f9dadefcc693b641705258780defce9c1fa0071e46d5b2/contract';
import endContract from '../../snapshots/ee60fcbb6aa7c27819f9dadefcc693b641705258780defce9c1fa0071e46d5b2/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'AiFreeMonth',
        columns: [
          col('attempts', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('month', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['month'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'AiUsage',
        columns: [
          col('attempts', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('day', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('kind', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('used', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('supporterUntil', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.addUnique({
        schema: 'public',
        table: 'AiUsage',
        constraint: 'AiUsage_userId_kind_day_key',
        columns: ['userId', 'kind', 'day'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AiUsage',
        index: 'AiUsage_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'AiUsage',
        foreignKey: {
          name: 'AiUsage_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
