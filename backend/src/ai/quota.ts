import { and } from '@prisma/orm-postgres/orm-client'
import {
  aiQuotaBlock,
  aiQuotaLeft,
  aiTier,
  AI_ALLOWANCES,
  utcDay,
  utcMonth,
  type AiKind,
  type AiKindQuota,
  type AiQuotaScope,
  type AiTier,
  type AiUsageCount,
} from '@scale/shared'
import { db } from '../prisma/db.js'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Client = typeof db | Transaction

/** One user's count for each kind this UTC month, from their AiUsage rows. */
async function readUsage(client: Client, userId: number, now: Date): Promise<Record<AiKind, AiUsageCount>> {
  const today = utcDay(now)
  const rows = await client.orm.public.AiUsage.where((u) => and(u.userId.eq(userId), u.day.gte(`${utcMonth(now)}-01`)))
    .select('kind', 'day', 'used', 'attempts')
    .all()
  const usage: Record<AiKind, AiUsageCount> = {
    meal: { usedToday: 0, attemptsToday: 0, usedMonth: 0 },
    label: { usedToday: 0, attemptsToday: 0, usedMonth: 0 },
  }
  for (const row of rows) {
    const count = usage[row.kind as AiKind]
    if (!count) continue
    count.usedMonth += row.used
    if (row.day === today) {
      count.usedToday = row.used
      count.attemptsToday = row.attempts
    }
  }
  return usage
}

/**
 * Takes one attempt and one use of `kind` for the user, or says which limit refuses it: all or
 * nothing, before the provider is asked. The user's row stays locked until the end, so two
 * requests of one user run one after the other and can't both take the last use. A free user's
 * attempt also counts against `freeMonthlyCap`, shared by every free user: the counter is raised
 * only while under the cap, in one statement, so it can't go over either.
 */
export async function reserveAi(
  userId: number,
  kind: AiKind,
  now: Date,
  freeMonthlyCap: number,
): Promise<{ ok: true; tier: AiTier } | { ok: false; scope: AiQuotaScope }> {
  return db.transaction(async (tx) => {
    const user = await tx.orm.public.User.where({ id: userId }).select('id', 'supporterUntil').forNoKeyUpdate().first()
    if (!user) throw new Error(`User ${userId} not found`)
    const tier = aiTier(user.supporterUntil, now)

    const usage = await readUsage(tx, userId, now)
    const scope = aiQuotaBlock(tier, kind, usage[kind])
    if (scope) return { ok: false, scope } as const

    if (tier === 'free') {
      const month = utcMonth(now)
      const raised = await tx.execute(
        tx.raw.sql`INSERT INTO "AiFreeMonth" ("month", "attempts") VALUES (${month}, 1)
          ON CONFLICT ("month") DO UPDATE SET "attempts" = "AiFreeMonth"."attempts" + 1
          WHERE "AiFreeMonth"."attempts" < ${freeMonthlyCap}`
          .affectedCount()
          .build(),
      )
      // With a cap of 0, the first insert still goes through: refused here, and rolled back.
      if (raised.affectedRows === 0 || freeMonthlyCap <= 0) throw new GlobalCapReached()
    }

    await tx.execute(
      tx.raw.sql`INSERT INTO "AiUsage" ("userId", "kind", "day", "used", "attempts") VALUES (${userId}, ${kind}, ${utcDay(now)}, 1, 1)
        ON CONFLICT ("userId", "kind", "day") DO UPDATE
        SET "used" = "AiUsage"."used" + 1, "attempts" = "AiUsage"."attempts" + 1`
        .affectedCount()
        .build(),
    )
    return { ok: true, tier } as const
  }).catch((error: unknown) => {
    // Thrown, not returned, so that the free counter's raise is rolled back.
    if (error instanceof GlobalCapReached) return { ok: false, scope: 'global' } as const
    throw error
  })
}

class GlobalCapReached extends Error {}

/**
 * Gives the use taken by reserveAi back: the answer had no result (a refusal, or the provider
 * failed). The attempt stays counted. One statement, so it can't undo a reservation made meanwhile.
 * `day`: the day of the reservation, which may be yesterday by now.
 */
export async function releaseUse(userId: number, kind: AiKind, day: string): Promise<void> {
  await db.execute(
    db.raw.sql`UPDATE "AiUsage" SET "used" = "used" - 1
      WHERE "userId" = ${userId} AND "kind" = ${kind} AND "day" = ${day} AND "used" > 0`
      .affectedCount()
      .build(),
  )
}

/** What the user has left for each kind, as GET /api/ai/quota answers it. */
export async function readQuota(userId: number, now: Date, freeMonthlyCap: number) {
  const user = await db.orm.public.User.where({ id: userId }).select('id', 'supporterUntil').first()
  if (!user) throw new Error(`User ${userId} not found`)
  const tier = aiTier(user.supporterUntil, now)
  const usage = await readUsage(db, userId, now)

  let globalFull = false
  if (tier === 'free') {
    const row = await db.orm.public.AiFreeMonth.where({ month: utcMonth(now) }).first()
    globalFull = (row?.attempts ?? 0) >= freeMonthlyCap
  }

  const kindQuota = (kind: AiKind): AiKindQuota => {
    const blockedBy = aiQuotaBlock(tier, kind, usage[kind]) ?? (globalFull ? 'global' : null)
    return {
      left: blockedBy ? 0 : aiQuotaLeft(tier, kind, usage[kind]),
      perDay: AI_ALLOWANCES[tier][kind].day,
      blockedBy,
    }
  }
  return {
    supporter: tier === 'supporter',
    supporterUntil: user.supporterUntil?.toISOString() ?? null,
    meal: kindQuota('meal'),
    label: kindQuota('label'),
  }
}
