import test from 'node:test'
import assert from 'node:assert/strict'
import { retryDeadline, remainingSeconds, formatCooldown, rateLimitSource } from '../src/utils/rateLimit.ts'

const now = Date.parse('2026-12-27T10:00:00Z')
test('honors a positive Retry-After header', () => {
  assert.equal(retryDeadline('120', now), now + 120_000)
  assert.equal(remainingSeconds(retryDeadline('120', now), now + 1001), 119)
})
test('falls back to sixty seconds for missing or invalid hints', () => {
  for (const value of [null, '', '0', '-1', '1.5', 'NaN', '999999999999999999999']) {
    assert.equal(retryDeadline(value, now), now + 60_000)
  }
})
test('caps abnormal waits and handles expiry without negative values', () => {
  assert.equal(retryDeadline('999999', now), now + 86_400_000)
  assert.equal(remainingSeconds(null, now), 0)
  assert.equal(remainingSeconds(now - 1, now), 0)
  assert.equal(remainingSeconds(now + 1, now), 1)
})
test('formats seconds, minutes and hours', () => {
  assert.equal(formatCooldown(59), '59s')
  assert.equal(formatCooldown(61), '1m 1s')
  assert.equal(formatCooldown(3661), '1h 1m 1s')
})

test('distinguishes GitHub quota limits from application or unknown limits', () => {
  assert.equal(rateLimitSource('github'), 'github')
  assert.equal(rateLimitSource('application'), 'application')
  assert.equal(rateLimitSource(null), 'application')
  assert.equal(rateLimitSource('unrecognized'), 'application')
})
