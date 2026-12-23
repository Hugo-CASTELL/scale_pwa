import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { and } from '@prisma/orm-postgres/orm-client'
import { foodLogSyncInput, foodLogSyncOutput, SYNC_MAX_CHANGES, type FoodLogEntry } from '@scale/shared'
import { requireAuth, type AuthEnv } from '../auth/middleware.js'
import type { Models } from '../prisma/contract.d.js'
import { db } from '../prisma/db.js'

/**
 * Entries per answer at most. More than one version can hold (SYNC_MAX_CHANGES), so a
 * page cut on a whole version still has entries, and a device never gets half a version.
 */
const PULL_LIMIT = 2 * SYNC_MAX_CHANGES

type Row = Omit<Models.public_FoodLogEntry, 'user'>

/** Wire format (times in ms, no brand rather than null) to a row. */
function toRow(entry: FoodLogEntry, userId: number, version: number): Row {
  return {
    ...entry,
    brand: entry.brand ?? null,
    createdAt: new Date(entry.createdAt),
    updatedAt: new Date(entry.updatedAt),
    deletedAt: entry.deletedAt === null ? null : new Date(entry.deletedAt),
    userId,
    version,
  }
}

function fromRow({ userId: _userId, version: _version, brand, ...row }: Row): FoodLogEntry {
  return {
    ...row,
    ...(brand === null ? {} : { brand }),
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
    deletedAt: row.deletedAt?.getTime() ?? null,
  }
}

export const foodLogRoutes = new Hono<AuthEnv>().post(
  '/sync',
  requireAuth,
  zValidator('json', foodLogSyncInput),
  async (c) => {
    const userId = c.var.user!.id
    const { changes, cursor } = c.req.valid('json')

    const answer = await db.transaction(async (tx) => {
      // Locks the user until the transaction ends: two syncs of the same user run one
      // after the other, so versions commit in order and a device asking for "newer
      // than N" can't miss one. No key lock, so sign-ins (sessions point to the user)
      // don't wait.
      const user = await tx.orm.public.User.where({ id: userId }).forNoKeyUpdate().first()
      if (!user) throw new Error(`User ${userId} not found`)
      const version = user.foodLogVersion + 1

      // Last writer wins: a change is kept if the entry is new here, or if the device
      // changed it after the copy we have. An id of another user's entry is ignored.
      const ids = changes.map(({ id }) => id)
      const stored = ids.length
        ? await tx.orm.public.FoodLogEntry.where((e) => e.id.in(ids)).select('id', 'userId', 'updatedAt').all()
        : []
      const storedById = new Map(stored.map((row) => [row.id, row]))
      const created: Row[] = []
      const updated: Row[] = []
      for (const change of changes) {
        const row = storedById.get(change.id)
        if (!row) created.push(toRow(change, userId, version))
        else if (row.userId === userId && change.updatedAt > row.updatedAt.getTime()) {
          updated.push(toRow(change, userId, version))
        }
      }

      if (created.length + updated.length > 0) {
        if (created.length) await tx.orm.public.FoodLogEntry.createAndCount(created)
        for (const { id, ...values } of updated) await tx.orm.public.FoodLogEntry.where({ id }).update(values)
        await tx.orm.public.User.where({ id: userId }).update({ foodLogVersion: version })
      }

      // What the device hasn't seen, oldest version first. One more than a page, to know if there are others.
      const rows = await tx.orm.public.FoodLogEntry.where((e) => and(e.userId.eq(userId), e.version.gt(cursor)))
        .orderBy((e) => e.version.asc())
        .limit(PULL_LIMIT + 1)
        .all()
      if (rows.length <= PULL_LIMIT) {
        return { entries: rows.map(fromRow), cursor: rows.at(-1)?.version ?? cursor, more: false }
      }
      // Cut before the last version of the page: it may go on in the next one.
      const lastVersion = rows[PULL_LIMIT - 1]!.version
      const page = rows.filter((row) => row.version < lastVersion)
      return { entries: page.map(fromRow), cursor: page.at(-1)!.version, more: true }
    })

    // Throws (HTTP 500) if the table and the DTO no longer match.
    return c.json(foodLogSyncOutput.parse(answer), 200)
  },
)
