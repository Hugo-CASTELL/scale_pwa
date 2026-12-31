/**
 * Against the database in DATABASE_URL (the dev Postgres, migrated): `pnpm test` in backend/.
 * Every test works in 2099, so real counters are never touched, and removes what it made.
 */
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { AI_SUPPORTER_DAILY_CAP, utcDay } from '@scale/shared'
import { db } from '../prisma/db.js'
import { readQuota, releaseUse, reserveAi } from './quota.js'

const NOW = new Date('2099-01-15T12:00:00Z')
const NO_CAP = 1_000_000
const made: number[] = []

async function makeUser(supporterUntil: Date | null = null): Promise<number> {
  const user = await db.orm.public.User.create({ email: `quota-test-${crypto.randomUUID()}@test.invalid`, supporterUntil })
  made.push(user.id)
  return user.id
}

/** Uses already taken on an earlier day of the month. */
async function usedOn(userId: number, day: string, used: number) {
  await db.orm.public.AiUsage.create({ userId, kind: 'meal', day, used, attempts: used })
}

const reserve = (userId: number, kind: 'meal' | 'label' = 'meal', cap = NO_CAP, now = NOW) => reserveAi(userId, kind, now, cap)

afterEach(async () => {
  // AiUsage goes with its user (cascade).
  if (made.length) await db.orm.public.User.where((u) => u.id.in(made)).deleteAll()
  made.length = 0
  await db.orm.public.AiFreeMonth.where((m) => m.month.gte('2099')).deleteAll()
})

afterAll(async () => {
  await db.close()
})

describe('reserveAi', () => {
  it('gives a free user one meal a day', async () => {
    const id = await makeUser()
    expect(await reserve(id)).toEqual({ ok: true, tier: 'free' })
    expect(await reserve(id)).toEqual({ ok: false, scope: 'day' })
    // Labels are counted apart.
    expect(await reserve(id, 'label')).toMatchObject({ ok: true })
    // The next UTC day, it's back.
    expect(await reserve(id, 'meal', NO_CAP, new Date('2099-01-16T00:00:00Z'))).toMatchObject({ ok: true })
  })

  it('stops a free user at 15 meals in the month', async () => {
    const id = await makeUser()
    await usedOn(id, '2099-01-01', 8)
    await usedOn(id, '2099-01-02', 7)
    expect(await reserve(id)).toEqual({ ok: false, scope: 'month' })
    // Last month's days don't count.
    const other = await makeUser()
    await usedOn(other, '2098-12-31', 15)
    expect(await reserve(other)).toMatchObject({ ok: true })
  })

  it('gives a supporter the fair-use cap a day, and an expired one the free allowance', async () => {
    const supporter = await makeUser(new Date('2099-02-01T00:00:00Z'))
    for (let i = 0; i < AI_SUPPORTER_DAILY_CAP; i++) expect(await reserve(supporter)).toEqual({ ok: true, tier: 'supporter' })
    expect(await reserve(supporter)).toEqual({ ok: false, scope: 'day' })

    const expired = await makeUser(new Date('2099-01-15T11:59:59Z'))
    expect(await reserve(expired)).toEqual({ ok: true, tier: 'free' })
    expect(await reserve(expired)).toEqual({ ok: false, scope: 'day' })
  })

  it('gives the use back after a refusal, but keeps the attempt', async () => {
    const id = await makeUser()
    for (let i = 0; i < 3; i++) {
      expect(await reserve(id, 'label')).toMatchObject({ ok: true })
      await releaseUse(id, 'label', utcDay(NOW))
    }
    const [row] = await db.orm.public.AiUsage.where({ userId: id, kind: 'label' }).all()
    expect(row).toMatchObject({ used: 0, attempts: 3 })
    // Three attempts a day, results or not.
    expect(await reserve(id, 'label')).toEqual({ ok: false, scope: 'day' })
  })

  it('caps free attempts of everyone together, not supporters', async () => {
    const a = await makeUser()
    const b = await makeUser()
    const c = await makeUser()
    const supporter = await makeUser(new Date('2100-01-01T00:00:00Z'))
    expect(await reserve(a, 'meal', 2)).toMatchObject({ ok: true })
    expect(await reserve(b, 'meal', 2)).toMatchObject({ ok: true })
    expect(await reserve(c, 'meal', 2)).toEqual({ ok: false, scope: 'global' })
    expect(await reserve(supporter, 'meal', 2)).toEqual({ ok: true, tier: 'supporter' })
    // The refused request took nothing.
    expect(await db.orm.public.AiUsage.where({ userId: c }).all()).toEqual([])
    expect((await readQuota(c, NOW, 2)).meal).toMatchObject({ left: 0, blockedBy: 'global' })
    // A cap of 0 refuses every free request.
    const d = await makeUser()
    expect(await reserve(d, 'label', 0, new Date('2099-03-01T00:00:00Z'))).toEqual({ ok: false, scope: 'global' })
  })

  it("doesn't let two requests at once both take the last use", async () => {
    const id = await makeUser()
    const results = await Promise.all([reserve(id), reserve(id), reserve(id)])
    expect(results.filter((r) => r.ok)).toHaveLength(1)
    const [row] = await db.orm.public.AiUsage.where({ userId: id, kind: 'meal' }).all()
    expect(row).toMatchObject({ used: 1, attempts: 1 })
  })

  it("doesn't let two users at once both take the last free attempt", async () => {
    const users = await Promise.all([makeUser(), makeUser(), makeUser()])
    const results = await Promise.all(users.map((id) => reserve(id, 'meal', 1)))
    expect(results.filter((r) => r.ok)).toHaveLength(1)
    const [month] = await db.orm.public.AiFreeMonth.where({ month: '2099-01' }).all()
    expect(month?.attempts).toBe(1)
  })
})

describe('readQuota', () => {
  it('tells what is left, and why none is', async () => {
    const id = await makeUser()
    expect(await readQuota(id, NOW, NO_CAP)).toEqual({
      supporter: false,
      supporterUntil: null,
      meal: { left: 1, perDay: 1, blockedBy: null },
      label: { left: 1, perDay: 1, blockedBy: null },
    })
    await reserve(id)
    expect((await readQuota(id, NOW, NO_CAP)).meal).toEqual({ left: 0, perDay: 1, blockedBy: 'day' })
  })
})
