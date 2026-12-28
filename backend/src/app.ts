import { Hono } from 'hono'
import { csrf } from 'hono/csrf'
import { sessionMiddleware, type AuthEnv } from './auth/middleware.js'
import { aiRoutes } from './routes/ai.js'
import { authRoutes } from './routes/auth.js'
import { foodLogRoutes } from './routes/foodLog.js'
import { foodRoutes } from './routes/foods.js'
import { planRoutes } from './routes/plans.js'
import { usdaRoutes } from './routes/usda.js'
import { weightRoutes } from './routes/weights.js'

const apiRoutes = new Hono<AuthEnv>()
  // Same-origin only: rejects cross-site form posts (on top of SameSite=Lax).
  .use(csrf())
  .use(sessionMiddleware)
  .route('/auth', authRoutes)
  .route('/weights', weightRoutes)
  .route('/plans', planRoutes)
  .route('/usda', usdaRoutes)
  .route('/food-log', foodLogRoutes)
  .route('/ai', aiRoutes)
  .route('/foods', foodRoutes)

const app = new Hono()
  .get('/', (c) => {
    return c.text('Hello Hono!')
  })
  .route('/api', apiRoutes)

export default app
export type AppType = typeof apiRoutes
