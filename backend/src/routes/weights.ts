import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { weightInput } from '@scale/shared'
import { requireAuth, type AuthEnv } from '../auth/middleware.js'

export const weightRoutes = new Hono<AuthEnv>()
  .post(
    '/',
    requireAuth,
    zValidator('json', weightInput),
    (c) => {
      const { date, weightKg } = c.req.valid('json')
      return c.json({ saved: true, userId: c.var.user.id, date, weightKg })
    },
  )
