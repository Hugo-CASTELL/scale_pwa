import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { and } from '@prisma/orm-postgres/orm-client'
import { PLAN_CONSENT_VERSION, SYNC_MAX_CHANGES, planSyncInput, planSyncOutput, type PlanData, type PlanEntry, type PlanResult } from '@scale/shared'
import { requireAuth, type AuthEnv } from '../auth/middleware.js'
import type { Models } from '../prisma/contract.d.js'
import { db } from '../prisma/db.js'

/** Plans per answer at most, as for weights: a page cut on a whole version still has plans. */
const PULL_LIMIT = 2 * SYNC_MAX_CHANGES

type Row = Omit<Models.public_Plan, 'user'>
type NewRow = Omit<Row, 'id'>

/** Wire format (times in ms) to a row. The id is the server's: the database makes it. */
function toRow(entry: PlanEntry, userId: number, version: number): NewRow {
  return {
    ...entry,
    updatedAt: new Date(entry.updatedAt),
    deletedAt: entry.deletedAt === null ? null : new Date(entry.deletedAt),
    userId,
    version,
  }
}

// `data` and `result` come back as plain JSON: planSyncOutput checks them before they leave.
// Both null: a stop, no goal from that day on.
function fromRow({ from, data, result, updatedAt, deletedAt }: Row): PlanEntry {
  const base = { from, updatedAt: updatedAt.getTime(), deletedAt: deletedAt?.getTime() ?? null }
  return data === null || result === null
    ? { ...base, data: null, result: null }
    : { ...base, data: data as PlanData, result: result as PlanResult }
}

/**
 * Create, update, delete and read in one call, like the weights: the device pushes the plans
 * it changed and pulls what changed since its cursor (0 the first time: every plan).
 */
export const planRoutes = new Hono<AuthEnv>().post(
  '/sync',
  requireAuth,
  zValidator('json', planSyncInput),
  async (c) => {
    const user = c.var.user!
    // Plans are data the consent text of version 1 didn't name: none stored without the newer one.
    if (user.consentVersion < PLAN_CONSENT_VERSION) return c.json({ error: 'consent_required' } as const, 403)
    const userId = user.id
    const { changes, cursor } = c.req.valid('json')

    const answer = await db.transaction(async (tx) => {
      // Locks the user until the transaction ends, as for weights: versions commit in order,
      // and two syncs can't create the same day twice.
      const locked = await tx.orm.public.User.where({ id: userId }).forNoKeyUpdate().first()
      if (!locked) throw new Error(`User ${userId} not found`)
      const version = locked.planVersion + 1

      // Last writer wins: a change is kept if the day is new here, or if the device changed
      // it after the copy we have.
      const days = changes.map(({ from }) => from)
      const stored = days.length
        ? await tx.orm.public.Plan.where((p) => and(p.userId.eq(userId), p.from.in(days)))
            .select('id', 'from', 'updatedAt')
            .all()
        : []
      const storedByDay = new Map(stored.map((row) => [row.from, row]))
      const created: NewRow[] = []
      const updated: Row[] = []
      for (const change of changes) {
        const row = storedByDay.get(change.from)
        if (!row) created.push(toRow(change, userId, version))
        else if (change.updatedAt > row.updatedAt.getTime()) {
          updated.push({ id: row.id, ...toRow(change, userId, version) })
        }
      }

      if (created.length + updated.length > 0) {
        if (created.length) await tx.orm.public.Plan.createAndCount(created)
        for (const { id, ...values } of updated) await tx.orm.public.Plan.where({ id }).update(values)
        await tx.orm.public.User.where({ id: userId }).update({ planVersion: version })
      }

      // What the device hasn't seen, oldest version first. One more than a page, to know if there are others.
      const rows = await tx.orm.public.Plan.where((p) => and(p.userId.eq(userId), p.version.gt(cursor)))
        .orderBy((p) => p.version.asc())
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
    return c.json(planSyncOutput.parse(answer), 200)
  },
)
