import test from 'node:test'
import assert from 'node:assert/strict'
import { buildDeveloperInsights } from '../src/utils/developerInsights.ts'
import { developerInsightsReport } from '../src/utils/analyticsReports.ts'
import { createCsv, createPdf } from '../src/utils/reportExport.ts'

const day = (date, count) => ({ date, count, level: count ? 1 : 0 })
const calendar = days => ({ days, totalContributions: days.reduce((sum, item) => sum + item.count, 0) })
const daysFrom = (start, count, value) => Array.from({ length: count }, (_, i) =>
  day(new Date(Date.parse(start) + i * 86_400_000).toISOString().slice(0, 10), typeof value === 'function' ? value(i) : value))

test('selects inclusive date windows, reports missing coverage and preserves the input order', () => {
  const source = calendar([day('2026-01-05', 5), day('2026-01-01', 2), day('2026-01-03', 0), day('2026-01-04', 3)])
  const all = buildDeveloperInsights(source, 'all')
  assert.equal(all.start, '2026-01-01')
  assert.equal(all.end, '2026-01-05')
  assert.equal(all.expectedDays, 5)
  assert.equal(all.reportedDays, 4)
  assert.equal(all.missingDays, 1)
  assert.equal(all.total, 10)
  assert.equal(all.activeRate, 75)
  assert.equal(all.average, 2.5)
  assert.equal(all.trailingStreak, 2)
  assert.equal(all.longestStreak, 2)
  assert.equal(all.bestDay.date, '2026-01-05')
  assert.equal(source.days[0].date, '2026-01-05')
  const recent = buildDeveloperInsights(source, 30)
  assert.equal(recent.start, '2025-12-07')
  assert.equal(recent.expectedDays, 30)
  assert.equal(recent.missingDays, 26)
  assert.equal(recent.reportedDays, 4)
})

test('uses UTC weekday averages rather than totals, preserves unavailable weekdays and ties', () => {
  const result = buildDeveloperInsights(calendar([
    day('2026-01-04', 3), day('2026-01-11', 3), // Sunday average 3, total 6
    day('2026-01-05', 4), day('2026-01-06', 4), day('2026-01-07', 0),
  ]), 'all')
  assert.deepEqual(result.peakWeekdays, ['Monday', 'Tuesday'])
  assert.equal(result.weekdays[0].total, 6)
  assert.equal(result.weekdays[0].average, 3)
  assert.equal(result.weekdays[3].average, 0)
  assert.equal(result.weekdays[4].average, null)
})

test('compares two fully observed 28-day windows excluding the latest day', () => {
  const input = calendar(daysFrom('2026-01-01', 57, i => i === 56 ? 1000 : i < 28 ? 1 : 2))
  const result = buildDeveloperInsights(input, 90)
  assert.deepEqual(result.trend, {
    previousStart: '2026-01-01', previousEnd: '2026-01-28',
    recentStart: '2026-01-29', recentEnd: '2026-02-25',
    previousTotal: 28, recentTotal: 56, difference: 28, percentage: 100,
  })
  assert.equal(buildDeveloperInsights(input, 30).trend, null)
  const withGap = calendar(input.days.filter(day => day.date !== '2026-02-03'))
  assert.equal(buildDeveloperInsights(withGap, 'all').trend, null)
})

test('does not divide by a zero baseline; zero activity remains genuinely zero', () => {
  const result = buildDeveloperInsights(calendar(daysFrom('2026-01-01', 57, i => i >= 28 && i < 56 ? 1 : 0)), 'all')
  assert.equal(result.trend.previousTotal, 0)
  assert.equal(result.trend.recentTotal, 28)
  assert.equal(result.trend.percentage, null)
  assert.equal(result.trailingStreak, 0)
  const zero = buildDeveloperInsights(calendar(daysFrom('2026-01-01', 3, 0)), 'all')
  assert.equal(zero.activeRate, 0)
  assert.equal(zero.average, 0)
  assert.deepEqual(zero.peakWeekdays, [])
  assert.equal(zero.bestDay, null)
})

test('handles leap February, latest month, clipping and unreported months without fabricating zeros', () => {
  const complete = buildDeveloperInsights(calendar(daysFrom('2024-02-01', 30, 1)), 'all')
  assert.deepEqual(complete.months, [
    { month: '2024-02', expectedDays: 29, reportedDays: 29, activeDays: 29, total: 29, complete: true },
    { month: '2024-03', expectedDays: 1, reportedDays: 1, activeDays: 1, total: 1, complete: false },
  ])
  const missing = buildDeveloperInsights(calendar([day('2026-01-31', 2), day('2026-03-01', 0)]), 'all')
  assert.deepEqual(missing.months[1], { month: '2026-02', expectedDays: 28, reportedDays: 0, activeDays: 0, total: null, complete: false })
  const monthEnd = buildDeveloperInsights(calendar(daysFrom('2026-01-01', 31, 1)), 'all')
  assert.equal(monthEnd.months[0].complete, false)
  assert.equal(buildDeveloperInsights(calendar(daysFrom('2026-01-01', 31, 1)), 30).months[0].expectedDays, 30)
})

test('rejects invalid calendars, and streaks cannot cross missing days or range start', () => {
  assert.equal(buildDeveloperInsights(calendar([]), 'all'), null)
  assert.equal(buildDeveloperInsights(calendar([day('2026-01-01', 1), day('2026-01-01', 1)]), 'all'), null)
  const missing = buildDeveloperInsights(calendar([day('2026-01-01', 9), day('2026-01-03', 1)]), 'all')
  assert.equal(missing.trailingStreak, 1)
  assert.equal(missing.longestStreak, 1)
  const streak = buildDeveloperInsights(calendar(daysFrom('2026-01-01', 60, 1)), 30)
  assert.equal(streak.trailingStreak, 30)
  assert.equal(streak.longestStreak, 30)
})

test('exports selected insights, including explicit unavailable values and report context', () => {
  const insights = buildDeveloperInsights(calendar([day('2026-01-01', 2), day('2026-03-01', 0)]), 'all')
  const report = developerInsightsReport('Octocat', insights, new Date('2026-03-02T00:00:00Z'))
  assert.equal(report.slug, 'Octocat-insights-all')
  assert.match(report.notes[0], /Coverage: 2\/60 days/)
  assert.deepEqual(report.rows.find(row => row[0] === 'Monthly count' && row[1] === '2026-02'),
    ['Monthly count', '2026-02', null, '0/28 selected days; Partial'])
  assert.equal(report.rows.find(row => row[0] === '28-day trend')[2], null)
  assert.match(createCsv(report), /"Monthly count","2026-02","","0\/28 selected days; Partial"/)
  assert.ok(new TextDecoder().decode(createPdf(report)).startsWith('%PDF-1.4'))
})
