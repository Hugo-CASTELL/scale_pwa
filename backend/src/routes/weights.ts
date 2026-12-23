import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { and } from '@prisma/orm-postgres/orm-client'
import { SYNC_MAX_CHANGES, weightSyncInput, weightSyncOutput, type WeightEntry } from '@scale/shared'
import { requireAuth, type AuthEnv } from '../auth/middleware.js'
import type { Models } from '../prisma/contract.d.js'
import { db } from '../prisma/db.js'

/**
 * Weights per answer at most. More than one version can hold (SYNC_MAX_CHANGES), so a
 * page cut on a whole version still has weights, and a device never gets half a version.
 */
const PULL_LIMIT = 2 * SYNC_MAX_CHANGES

type Row = Omit<Models.public_Weight, 'user'>
type NewRow = Omit<Row, 'id'>

/** Wire format (times in ms) to a row. The id is the server's: the database makes it. */
function toRow(entry: WeightEntry, userId: number, version: number): NewRow {
  return {
    ...entry,
    updatedAt: new Date(entry.updatedAt),
    deletedAt: entry.deletedAt === null ? null : new Date(entry.deletedAt),
    userId,
    version,
  }
}

function fromRow({ date, weightKg, updatedAt, deletedAt }: Row): WeightEntry {
  return {
    date,
    weightKg,
    updatedAt: updatedAt.getTime(),
    deletedAt: deletedAt?.getTime() ?? null,
  }
}

/**
 * Create, update, delete and read in one call, like the food log: the device pushes the
 * days it changed (a deletion is a change with deletedAt set) and pulls what changed
 * since its cursor (0 the first time: every weight).
 */
export const weightRoutes = new Hono<AuthEnv>().post(
  '/sync',
  requireAuth,
  zValidator('json', weightSyncInput),
  async (c) => {
    const userId = c.var.user!.id
    const { changes, cursor } = c.req.valid('json')

    const answer = await db.transaction(async (tx) => {
      // Locks the user until the transaction ends: two syncs of the same user run one
      // after the other, so versions commit in order and a device asking for "newer
      // than N" can't miss one. Also keeps two syncs from creating the same day twice.
      const user = await tx.orm.public.User.where({ id: userId }).forNoKeyUpdate().first()
      if (!user) throw new Error(`User ${userId} not found`)
      const version = user.weightVersion + 1

      // Last writer wins: a change is kept if the day is new here, or if the device
      // changed it after the copy we have.
      const dates = changes.map(({ date }) => date)
      const stored = dates.length
        ? await tx.orm.public.Weight.where((w) => and(w.userId.eq(userId), w.date.in(dates)))
            .select('id', 'date', 'updatedAt')
            .all()
        : []
      const storedByDate = new Map(stored.map((row) => [row.date, row]))
      const created: NewRow[] = []
      const updated: Row[] = []
      for (const change of changes) {
        const row = storedByDate.get(change.date)
        if (!row) created.push(toRow(change, userId, version))
        else if (change.updatedAt > row.updatedAt.getTime()) {
          updated.push({ id: row.id, ...toRow(change, userId, version) })
        }
      }

      if (created.length + updated.length > 0) {
        if (created.length) await tx.orm.public.Weight.createAndCount(created)
        for (const { id, ...values } of updated) await tx.orm.public.Weight.where({ id }).update(values)
        await tx.orm.public.User.where({ id: userId }).update({ weightVersion: version })
      }

      // What the device hasn't seen, oldest version first. One more than a page, to know if there are others.
      const rows = await tx.orm.public.Weight.where((w) => and(w.userId.eq(userId), w.version.gt(cursor)))
        .orderBy((w) => w.version.asc())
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
    return c.json(weightSyncOutput.parse(answer), 200)
  },
)
