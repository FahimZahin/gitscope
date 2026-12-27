// Only trust a bounded Retry-After hint from the API, not arbitrary timestamps in error bodies.
const MAX_WAIT_SECONDS = 24 * 60 * 60

export function retryDeadline(value: string | null, now = Date.now()): number {
  if (value && /^\d+$/.test(value.trim())) {
    const seconds = Number(value.trim())
    if (Number.isSafeInteger(seconds) && seconds > 0) return now + Math.min(seconds, MAX_WAIT_SECONDS) * 1000
  }
  return now + 60_000
}

export function remainingSeconds(deadline: number | null, now = Date.now()): number {
  return deadline === null ? 0 : Math.max(0, Math.ceil((deadline - now) / 1000))
}

export function formatCooldown(seconds: number): string {
  const rounded = Math.max(0, Math.ceil(seconds))
  const hours = Math.floor(rounded / 3600)
  const minutes = Math.floor((rounded % 3600) / 60)
  const remainder = rounded % 60
  return hours > 0 ? `${hours}h ${minutes}m ${remainder}s`
    : minutes > 0 ? `${minutes}m ${remainder}s` : `${remainder}s`
}

export type RateLimitSource = 'github' | 'application'

export function rateLimitSource(header: string | null): RateLimitSource {
  return header === 'github' ? 'github' : 'application'
}
