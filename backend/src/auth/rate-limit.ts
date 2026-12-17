/**
 * Minimal fixed-window rate limiter kept in memory. Fine for a single backend
 * instance; move it to Postgres or Redis if the backend is ever scaled out.
 */
export class RateLimiter {
  private hits = new Map<string, number[]>()
  private readonly rules: { max: number; windowMs: number }[]

  constructor(rules: { max: number; windowMs: number }[]) {
    this.rules = rules
  }

  /** Records a hit and returns false if any rule is exceeded. */
  take(key: string): boolean {
    const now = Date.now()
    const longest = Math.max(...this.rules.map((r) => r.windowMs))
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < longest)
    const blocked = this.rules.some(
      (r) => recent.filter((t) => now - t < r.windowMs).length >= r.max,
    )
    if (!blocked) recent.push(now)
    this.hits.set(key, recent)
    if (this.hits.size > 10_000) this.prune(now, longest)
    return !blocked
  }

  private prune(now: number, longest: number) {
    for (const [k, ts] of this.hits) {
      if (ts.every((t) => now - t >= longest)) this.hits.delete(k)
    }
  }
}
