import test from 'node:test'
import assert from 'node:assert/strict'
import { buildContributionWeeks, summarizeContributions, isContributionCalendar, isContributionDate } from '../src/utils/contributionAnalytics.ts'

const day = (date, count) => ({ date, count, level: count ? 1 : 0 })

test('summarizes real days, breaks streaks at missing or zero days and retains best day', () => {
  const days = [day('2026-01-05', 5), day('2026-01-01', 3), day('2026-01-02', 2), day('2026-01-04', 4), day('2026-01-06', 0)]
  assert.deepEqual(summarizeContributions(days), { total: 14, activeDays: 4, longestStreak: 2, bestDay: day('2026-01-05', 5) })
  assert.equal(days[0].date, '2026-01-05')
})

test('empty and zero contribution summaries are accurate', () => {
  assert.deepEqual(summarizeContributions([]), { total: 0, activeDays: 0, longestStreak: 0, bestDay: null })
  assert.equal(summarizeContributions([day('2026-01-01', 0)]).bestDay, null)
})

test('calendar aligns to weeks, preserves gaps and crosses years', () => {
  const weeks = buildContributionWeeks([day('2025-12-31', 4), day('2026-01-04', 0)])
  assert.equal(weeks.length, 2)
  assert.equal(weeks[0].date, '2025-12-28')
  assert.equal(weeks[0].days[3].count, 4)
  assert.equal(weeks[0].days[4], null)
  assert.equal(weeks[1].days[0].count, 0)
})

test('calendar validation rejects invalid dates, duplicates, levels and totals', () => {
  assert.equal(isContributionDate('2026-02-30'), false)
  assert.equal(isContributionDate('2024-02-29'), true)
  const valid = { totalContributions: 3, days: [day('2026-01-01', 3)] }
  assert.equal(isContributionCalendar(valid), true)
  assert.equal(isContributionCalendar({ ...valid, totalContributions: 2 }), false)
  assert.equal(isContributionCalendar({ totalContributions: 6, days: [...valid.days, ...valid.days] }), false)
  assert.equal(isContributionCalendar({ totalContributions: 3, days: [{ ...valid.days[0], level: 0 }] }), false)
  assert.equal(isContributionCalendar({ totalContributions: 0, days: [] }), false)
  assert.equal(isContributionCalendar({ totalContributions: 6, days: [day('2020-01-01', 3), day('2026-01-01', 3)] }), false)
})


// Synthetic daily counts reproduce the user's reported aggregate and exact date range.
function weekAlignedCalendar(length) {
  const start = Date.parse('2025-12-21')
  const days = Array.from({ length }, (_, index) =>
    day(new Date(start + index * 86_400_000).toISOString().slice(0, 10), index < 19 ? 2 : 1))
  return { totalContributions: days.reduce((sum, item) => sum + item.count, 0), days }
}

test('accepts the 370-day week-aligned response and preserves all 389 contributions', () => {
  const actualShape = weekAlignedCalendar(370)
  assert.equal(actualShape.days.at(-1).date, '2026-12-25')
  assert.equal(actualShape.totalContributions, 389)
  assert.equal(isContributionCalendar(actualShape), true)
  assert.equal(buildContributionWeeks(actualShape.days).length, 53)
  assert.equal(summarizeContributions(actualShape.days).total, 389)
})

test('accepts up to 54 weeks but rejects larger or excessively sparse ranges', () => {
  assert.equal(isContributionCalendar(weekAlignedCalendar(378)), true)
  assert.equal(isContributionCalendar(weekAlignedCalendar(379)), false)
  assert.equal(isContributionCalendar({ totalContributions: 2, days: [
    day('2025-12-21', 1), day('2027-01-03', 1),
  ] }), false)
})
