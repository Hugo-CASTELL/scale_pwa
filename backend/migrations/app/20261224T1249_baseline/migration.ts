#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/484a3a417b78ecec33cc52ce6aac070e4745e97f474c540f291866b25dce988e/contract';
import endContract from '../../snapshots/484a3a417b78ecec33cc52ce6aac070e4745e97f474c540f291866b25dce988e/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'FoodLogEntry',
        columns: [
          col('brand', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('carbs', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('code', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('date', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('deletedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('fat', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('grams', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('kcal', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('protein', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('time', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('version', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'LoginCode',
        columns: [
          col('attempts', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('codeHash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('consumedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('expiresAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Session',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('expiresAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('lastSeenAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('userAgent', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'USDABrandedFoods',
        columns: [
          col('brandName', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('brandOwner', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('carbs', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('category', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('cholesterol', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('description', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('fat', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('fdcId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('fiber', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('gtin', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('importedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('kcal', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('protein', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('publicationDate', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('saturatedFat', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('servingSize', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('servingSizeUnit', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('sodium', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('sugars', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('transFat', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
        ],
        constraints: [primaryKey(['fdcId'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'USDADataset',
        columns: [
          col('dataType', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('file', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('importedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['dataType'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'USDAFoods',
        columns: [
          col('ash', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('calcium', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('carbs', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('category', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('cholesterol', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('choline', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('copper', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('dataType', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('description', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('fat', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('fdcId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('fiber', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('importedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('iron', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('kcal', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('magnesium', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('manganese', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('monounsaturatedFat', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('ndbNumber', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('phosphorus', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('polyunsaturatedFat', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('potassium', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('protein', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('publicationDate', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('saturatedFat', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('scientificName', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('selenium', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('sodium', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('starch', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('sugars', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('transFat', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('vitaminA', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('vitaminB1', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('vitaminB12', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('vitaminB2', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('vitaminB3', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('vitaminB5', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('vitaminB6', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('vitaminB9', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('vitaminC', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('vitaminD', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('vitaminE', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('vitaminK', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('water', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('zinc', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
        ],
        constraints: [primaryKey(['fdcId'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'User',
        columns: [
          col('consentedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('foodLogVersion', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('weightVersion', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Weight',
        columns: [
          col('date', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('deletedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('version', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('weightKg', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'User',
        constraint: 'User_email_key',
        columns: ['email'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Weight',
        constraint: 'Weight_userId_date_key',
        columns: ['userId', 'date'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'FoodLogEntry',
        index: 'FoodLogEntry_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'FoodLogEntry',
        index: 'FoodLogEntry_userId_version_idx_1a80c6cd',
        columns: ['userId', 'version'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'LoginCode',
        index: 'LoginCode_email_idx_46df9cad',
        columns: ['email'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Session',
        index: 'Session_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'USDABrandedFoods',
        index: 'USDABrandedFoods_gtin_idx_94c40a8d',
        columns: ['gtin'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'USDAFoods',
        index: 'USDAFoods_category_idx_f2600f8e',
        columns: ['category'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Weight',
        index: 'Weight_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Weight',
        index: 'Weight_userId_version_idx_1a80c6cd',
        columns: ['userId', 'version'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'FoodLogEntry',
        foreignKey: {
          name: 'FoodLogEntry_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Session',
        foreignKey: {
          name: 'Session_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Weight',
        foreignKey: {
          name: 'Weight_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
