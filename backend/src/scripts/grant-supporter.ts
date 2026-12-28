/**
 * Makes people supporters (shared's AI_ALLOWANCES) once they support Scale on Tipeee:
 * `pnpm supporter:grant a@x.com b@y.com --days 35` in dev, `./prod.sh grant …` in prod.
 * Sets User.supporterUntil to today + days (UTC midnight), and never shortens a later date.
 */
import { parseArgs } from 'node:util'
import { db } from '../prisma/db.js'

const DEFAULT_DAYS = 35

/** UTC midnight, `days` days after today. */
function untilFrom(now: Date, days: number): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days))
}

try {
  const { values, positionals } = parseArgs({
    options: { days: { type: 'string', default: String(DEFAULT_DAYS) } },
    allowPositionals: true,
  })
  const days = Number(values.days)
  if (!Number.isInteger(days) || days <= 0) throw new Error(`--days must be a positive whole number, not "${values.days}"`)
  // Emails are stored lowercased and trimmed at sign-in.
  const emails = [...new Set(positionals.map((email) => email.trim().toLowerCase()).filter(Boolean))]
  if (emails.length === 0) throw new Error('usage: grant-supporter <email>… [--days N]')

  const until = untilFrom(new Date(), days)
  const missing: string[] = []
  for (const email of emails) {
    const user = await db.orm.public.User.where({ email }).select('id', 'supporterUntil').first()
    if (!user) {
      missing.push(email)
      continue
    }
    if (user.supporterUntil && user.supporterUntil >= until) {
      console.log(`[grant] ${email}: kept, already a supporter until ${user.supporterUntil.toISOString().slice(0, 10)}`)
      continue
    }
    await db.orm.public.User.where({ id: user.id }).update({ supporterUntil: until })
    console.log(`[grant] ${email}: supporter until ${until.toISOString().slice(0, 10)}`)
  }
  if (missing.length > 0) {
    console.log(`[grant] no account for: ${missing.join(', ')}`)
    process.exitCode = 1
  }
} catch (error) {
  console.error('[grant] failed:', error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await db.close()
}
