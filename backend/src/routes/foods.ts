import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { and } from '@prisma/orm-postgres/orm-client'
import {
  barcode,
  FOOD_CONSENT_VERSION,
  foodInput,
  plausibilityProblems,
  saveFoodOutput,
  scaleFood,
  toGtin14,
} from '@scale/shared'
import { z } from 'zod'
import { requireAuth, type AuthEnv } from '../auth/middleware.js'
import { db } from '../prisma/db.js'

const barcodeInput = z.object({ code: barcode })

/**
 * The Scale database: foods read from nutrition labels and confirmed by users. Private ones
 * are only seen by their author, public ones by everyone. Found by barcode only for now.
 */
export const foodRoutes = new Hono<AuthEnv>()
  // The user's own food with this barcode first (theirs to trust), else the public one.
  .get('/barcode/:code', requireAuth, zValidator('param', barcodeInput), async (c) => {
    const userId = c.var.user!.id
    const gtin = toGtin14(c.req.valid('param').code)
    const own = await db.orm.public.Food.where((f) => and(f.userId.eq(userId), f.gtin.eq(gtin), f.deletedAt.isNull())).first()
    const row = own ?? (await db.orm.public.Food.where((f) => and(f.publicGtin.eq(gtin), f.deletedAt.isNull())).first())
    // Null when no food has this barcode: a 404 would look like a failure. The parse drops the
    // columns the client doesn't get, and throws (HTTP 500) if the table and the DTO no longer match.
    return c.json(row ? scaleFood.parse(row) : null, 200)
  })

  // Saves the values the user confirmed, checked again here: the client's checks are only a help.
  .post('/', requireAuth, zValidator('json', foodInput), async (c) => {
    const user = c.var.user!
    // Foods are data the consent text of version 3 didn't name.
    if (user.consentVersion < FOOD_CONSENT_VERSION) return c.json({ error: 'consent_required' } as const, 403)
    const input = c.req.valid('json')
    if (input.isPublic) {
      const problems = plausibilityProblems(input)
      if (problems.length > 0) return c.json({ error: 'implausible', problems } as const, 400)
    }

    const gtin = input.gtin === undefined ? null : toGtin14(input.gtin)
    const now = new Date()
    const values = {
      name: input.name,
      brand: input.brand || null,
      unit: input.unit,
      kcal: input.kcal,
      protein: input.protein,
      carbs: input.carbs,
      fat: input.fat,
      updatedAt: now,
      deletedAt: null,
    }

    const answer = await db.transaction(async (tx) => {
      // Without a barcode, it can't be found again by barcode: a new private food each time.
      if (gtin === null) {
        const created = await tx.orm.public.Food.create({ ...values, userId: user.id, isPublic: false, gtin: null, publicGtin: null })
        return { food: created, keptPrivate: false }
      }

      // Another user's public food is never overwritten: this one is then kept private.
      const publicRow = input.isPublic
        ? await tx.orm.public.Food.where({ publicGtin: gtin }).forNoKeyUpdate().first()
        : null
      const keptPrivate = publicRow !== null && publicRow.userId !== user.id
      const isPublic = input.isPublic && !keptPrivate
      const visibility = { isPublic, publicGtin: isPublic ? gtin : null }

      // One food per user and barcode: their earlier one, private or public, takes the new values.
      const saved = await tx.orm.public.Food.upsert({
        create: { ...values, ...visibility, userId: user.id, gtin },
        update: { ...values, ...visibility },
        conflictOn: { userId: user.id, gtin },
      })
      return { food: saved, keptPrivate }
    })

    return c.json(saveFoodOutput.parse(answer), 200)
  })
