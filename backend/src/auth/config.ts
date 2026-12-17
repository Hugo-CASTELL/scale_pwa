const DAY_MS = 24 * 60 * 60 * 1000

export const SESSION_TTL_MS = 90 * DAY_MS
/** Extend the session once less than this remains, so active users never expire. */
export const SESSION_RENEW_BELOW_MS = 45 * DAY_MS
/** Don't write `lastSeenAt` more often than this. */
export const SESSION_TOUCH_EVERY_MS = 15 * 60 * 1000

export const CODE_TTL_MS = 15 * 60 * 1000
export const CODE_MAX_ATTEMPTS = 5

/**
 * Secure cookies need HTTPS. On by default in production; set COOKIE_SECURE=false
 * to test the prod stack over plain http (e.g. http://localhost:8080).
 */
export const COOKIE_SECURE =
  (process.env['COOKIE_SECURE'] ?? (process.env['NODE_ENV'] === 'production' ? 'true' : 'false')) === 'true'

/** `__Host-` pins the cookie to this exact host and path `/`, and requires Secure. */
export const SESSION_COOKIE = COOKIE_SECURE ? '__Host-session' : 'session'
